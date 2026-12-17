import test from "node:test";
import assert from "node:assert/strict";
import { project, checkLAN, save } from "./capture.mjs";
import { mkdtemp, readFile, unlink, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

const series = (n=18, ms=null) => Array.from({ length:n }, () => ({
  peer:"hidden",work:1,probes:{ethernet:0,wifi:4,relay:ms,secret:"hidden"}
}));
test("exports only fixed names, measured RTTs and nulls", () => {
  assert.deepEqual(project(series(),"loopback"), {
    schema:"compute-lab.probes.v1", source:"loopback",
    probes:Array(18).fill({ethernet:0,wifi:4,relay:null})
  });
  for(const n of [17,201])assert.throws(()=>project(series(n),"lan"));
  for(const v of [NaN,-1,161,"10"])assert.throws(()=>project(series(18,v),"lan"));
});
test("private LAN only and fixed IDs",()=>{
  const paths=["ethernet","wifi","relay"].map(id=>({id,source:"192.168.1.1",peer:"10.0.0.2"}));
  checkLAN({paths});
  checkLAN({paths:paths.slice(0,1)});
  checkLAN({paths:paths.slice(0,2)});
  assert.equal(project(Array(18).fill({probes:{wifi:12}}),"lan").probes[0].relay,null);
  assert.throws(()=>checkLAN({paths,rounds:17}));
  for(const peer of ["127.0.0.1","8.8.8.8"])assert.throws(()=>checkLAN({paths:paths.map(p=>({...p,peer}))}));
  assert.throws(()=>checkLAN({paths:paths.map(p=>({...p,id:"custom"}))}));
});
test("an existing trace cannot be overwritten",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"probe-test-"));
  const path=join(dir,"trace.json");
  const original=project(series(),"lan");
  try {
    await save(path,original);
    await assert.rejects(save(path,project(series(24),"loopback")),{code:"EEXIST"});
    assert.deepEqual(JSON.parse(await readFile(path,"utf8")),original);
  } finally { await unlink(path);await rmdir(dir); }
});
