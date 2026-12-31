const {test}=require('node:test');
const assert=require('node:assert/strict');
const {inflateSync}=require('node:zlib');
const {quantize,encode}=require('./engine.js');
function fixture(width,height,count=4){
  const rgba=new Uint8ClampedArray(width*height*4);
  for(let i=0;i<rgba.length;i++)rgba[i]=i%4===3?255:(i*71)%256;
  return {width,height,count,rgba};
}
test('reconstruct two flat colours exactly',()=>{
  const result=quantize({width:2,height:1,count:2,rgba:Uint8ClampedArray.of(255,0,0,255,0,0,0,255)});
  assert.equal(result.rmse,0);
  assert.equal(result.palette.length,2);
});
test('alpha composites on white',()=>{
  const input=fixture(1,1);input.rgba[3]=0;
  assert.deepEqual(quantize(input).palette,[[255,255,255]]);
});
test('bad dimensions and unsupported count',()=>{
  assert.throws(()=>quantize(fixture(3,4,7)));
  assert.throws(()=>quantize({...fixture(1,1),width:2}));
});
test('diffusion is deterministic and bounded',()=>{
  const f={...fixture(47,39,8),dither:true};
  const a=quantize(f);
  assert.deepEqual(a,quantize(f));
  assert.ok(a.index.every(i=>i<a.palette.length));
});
test('PNG round trip through independent zlib, odd row widths and multiple blocks',()=>{
  for(const count of [2,4,8,16]){
    const f=quantize(fixture(513,270,count)), png=Buffer.from(encode(f));
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert.equal(png[25],3);
    const bits=png[24],stride=1+Math.ceil(f.width*bits/8);
    const offset=png.indexOf('IDAT'),length=png.readUInt32BE(offset-4);
    const rows=inflateSync(png.subarray(offset+4,offset+4+length));
    assert.equal(rows.length,f.height*stride);
    for(let y=0;y<f.height;y++)for(let x=0;x<f.width;x++){
      const b=rows[y*stride+1+Math.floor(x*bits/8)];
      assert.equal((b>>(8-bits-(x*bits)%8))&((1<<bits)-1),f.index[y*f.width+x]);
    }
  }
});
test('budget chooses the lowest measured error and rejects infeasible limits',()=>{
  const fit=require('./optimize.js');
  const image=fixture(128,128);
  const r=fit({quantize,encode},image,5);
  assert.equal(r.trials.length,4);
  assert.ok(r.png.length<=5*1024);
  assert.equal(r.rmse,Math.min(...r.trials.filter(t=>t.bytes<=5*1024).map(t=>t.error)));
  assert.throws(()=>fit({quantize,encode},image,1),/No palette fits/);
});
