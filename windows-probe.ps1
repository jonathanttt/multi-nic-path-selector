#Requires -Version 7.0
<#
.SYNOPSIS
Checks one Windows IPv4 interface selection with a single connected UDP echo.
.DESCRIPTION
Outputs JSON on success. The interface readback confirms socket configuration
only. Use an independent packet capture to verify physical egress.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string] $SourceIp,
    [Parameter(Mandatory)][ValidateRange(1, 2147483647)][int] $IfIndex,
    [Parameter(Mandatory)][string] $PeerIp,
    [Parameter(Mandatory)][ValidateRange(1, 65535)][int] $Port,
    [ValidateRange(1, 60000)][int] $TimeoutMs = 1500
)

$ErrorActionPreference = 'Stop'
function ConvertTo-ProbeAddress([string] $Value) {
    $ip = [Net.IPAddress]::Parse($Value)
    if ($ip.AddressFamily -ne 'InterNetwork' -or $ip.ToString() -cne $Value) {
        throw 'Use canonical dotted-decimal IPv4 addresses.'
    }
    $b = $ip.GetAddressBytes()
    if ($b[0] -eq 127 -or $b[0] -eq 10 -or
        ($b[0] -eq 172 -and $b[1] -ge 16 -and $b[1] -le 31) -or
        ($b[0] -eq 192 -and $b[1] -eq 168)) {
        return $ip
    }
    throw 'Both endpoints must use loopback or RFC 1918 addresses.'
}

$socket = $null
try {
    if (-not $IsWindows) { throw 'This probe requires Windows.' }
    $source = ConvertTo-ProbeAddress $SourceIp
    $peer = ConvertTo-ProbeAddress $PeerIp
    if ([Net.IPAddress]::IsLoopback($source) -ne [Net.IPAddress]::IsLoopback($peer)) {
        throw 'Do not mix loopback and LAN endpoints.'
    }
    $socket = [Net.Sockets.Socket]::new('InterNetwork', 'Dgram', 'Udp')
    $level = [Net.Sockets.SocketOptionLevel]::IP
    $option = [Net.Sockets.SocketOptionName]31 # Winsock IP_UNICAST_IF
    $socket.SetSocketOption($level, $option, [Net.IPAddress]::HostToNetworkOrder($IfIndex))
    $socket.Bind([Net.IPEndPoint]::new($source, 0))
    $socket.Connect([Net.IPEndPoint]::new($peer, $Port))
    # Winsock takes network order when setting, but returns host order.
    $selected = [int]$socket.GetSocketOption($level, $option)
    if ($selected -ne $IfIndex) { throw "Unexpected interface readback ($selected)." }

    $socket.SendTimeout = $TimeoutMs
    $socket.ReceiveTimeout = $TimeoutMs
    $nonce = [byte[]]::new(16)
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($nonce) } finally { $rng.Dispose() }
    $hex = [BitConverter]::ToString($nonce).Replace('-', '').ToLowerInvariant()
    $message = "MNP1:${hex}:probe"
    $payload = [Text.Encoding]::ASCII.GetBytes($message)
    $buffer = [byte[]]::new($payload.Length + 1)
    $timer = [Diagnostics.Stopwatch]::StartNew()
    if ($socket.Send($payload) -ne $payload.Length) { throw 'Incomplete UDP send.' }
    $remaining = [int][Math]::Ceiling(($TimeoutMs - $timer.Elapsed.TotalMilliseconds) * 1000)
    if ($remaining -le 0 -or -not $socket.Poll($remaining, [Net.Sockets.SelectMode]::SelectRead)) {
        throw "Echo timed out after $TimeoutMs ms."
    }
    $received = $socket.Receive($buffer)
    $timer.Stop()
    if ($timer.Elapsed.TotalMilliseconds -gt $TimeoutMs) { throw 'Echo arrived after deadline.' }
    if ($received -ne $payload.Length -or
        -not [string]::Equals([Text.Encoding]::ASCII.GetString($buffer, 0, $received),
                              $message, [StringComparison]::Ordinal)) {
        throw 'Echo payload mismatch.'
    }
    [pscustomobject]@{
        ifIndex = $selected
        localPort = $socket.LocalEndPoint.Port
        rttMs = [Math]::Round($timer.Elapsed.TotalMilliseconds, 3)
        egressVerified = $false
    } | ConvertTo-Json -Compress
} finally {
    if ($null -ne $socket) { $socket.Dispose() }
}
