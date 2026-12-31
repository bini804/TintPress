'use strict';
const Press=(()=>{
  function nearest(p,palette){
    let best=Infinity,index=0;
    palette.forEach((q,i)=>{
      const cost=(q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2;
      if(cost<best){best=cost;index=i;}
    });
    return index;
  }

  // Accumulate exact means inside a 5-bit per channel histogram.
  function colors(rgb,count){
    const bins=new Map();
    for(let i=0;i<rgb.length;i+=3){
      const k=(rgb[i]>>3)*1024+(rgb[i+1]>>3)*32+(rgb[i+2]>>3);
      if(!bins.has(k))bins.set(k,[0,0,0,0]);
      const b=bins.get(k);
      for(let c=0;c<3;c++)b[c]+=rgb[i+c];
      b[3]++;
    }
    const data=Array.from(bins.values(),b=>[b[0]/b[3],b[1]/b[3],b[2]/b[3],b[3]]);
    function box(points){
      let weight=0;
      const lo=[256,256,256],hi=[-1,-1,-1],sum=[0,0,0];
      for(const p of points){
        weight+=p[3];
        for(let c=0;c<3;c++){
          lo[c]=Math.min(lo[c],p[c]);hi[c]=Math.max(hi[c],p[c]);
          sum[c]+=p[c]*p[3];
        }
      }
      const span=hi.map((v,i)=>v-lo[i]),range=Math.max(...span);
      return {points,mean:sum.map(x=>Math.round(x/weight)),score:range*weight,axis:span.indexOf(range),weight};
    }
    const boxes=[box(data)];
    while(boxes.length<count){
      boxes.sort((a,b)=>b.score-a.score);
      if(!boxes[0].score)break;
      const {points,axis,weight}=boxes.shift();
      points.sort((a,b)=>a[axis]-b[axis]);
      let acc=0,i=0;
      while(acc<weight/2 && i<points.length-1)acc+=points[i++][3];
      boxes.push(box(points.slice(0,i)),box(points.slice(i)));
    }
    let palette=boxes.map(b=>b.mean);
    for(let iter=0;iter<3;iter++){
      const groups=palette.map(()=>[]);
      for(const p of data)groups[nearest(p,palette)].push(p);
      palette=groups.filter(g=>g.length).map(g=>box(g).mean);
    }
    return palette;
  }

  function quantize({width:w,height:h,rgba,count,dither=false}){
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>1500000||
      !(rgba instanceof Uint8ClampedArray)||rgba.length!==w*h*4||![2,4,8,16].includes(count))
      throw Error('Use a valid image up to 1.5 megapixels and a supported palette.');
    const rgb=new Uint8ClampedArray(w*h*3);
    for(let i=0;i<w*h;i++){
      const a=rgba[i*4+3]/255;
      for(let c=0;c<3;c++)rgb[i*3+c]=a*rgba[i*4+c]+(1-a)*255;
    }
    const palette=colors(rgb,count),index=new Uint8Array(w*h),work=Float32Array.from(rgb);
    let error=0;
    for(let i=0;i<w*h;i++){
      const x=i%w,j=i*3;
      index[i]=nearest(work.subarray(j,j+3),palette);
      const q=palette[index[i]];
      for(let c=0;c<3;c++){
        const offset=j+c;
        error+=(rgb[offset]-q[c])**2;
        if(!dither)continue;
        const delta=(work[offset]-q[c])/16;
        if(x+1<w)work[offset+3]+=delta*7;
        if(i+w<w*h){
          if(x>0)work[offset+3*w-3]+=delta*3;
          work[offset+3*w]+=delta*5;
          if(x+1<w)work[offset+3*w+3]+=delta;
        }
      }
    }
    return {palette,index,rmse:Math.sqrt(error/(w*h*3)),width:w,height:h};
  }
  const be=n=>[n>>>24,(n>>>16)&255,(n>>>8)&255,n&255];
  function chunk(name,body){
    const bytes=Array.from(name,ch=>ch.charCodeAt(0)).concat(body);
    let crc=-1;
    for(const value of bytes){
      crc^=value;
      for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    return be(body.length).concat(bytes,be(~crc));
  }

  // Stored DEFLATE blocks avoid dependencies. Compression is from indexing and bit packing.
  function store(bytes){
    const stream=[120,1];
    let a=1,b=0;
    for(let i=0;i<bytes.length;i+=65535){
      const n=Math.min(65535,bytes.length-i);
      stream.push(+(i+n===bytes.length),n&255,n>>8,(~n)&255,(~n>>8)&255);
      for(let j=i;j<i+n;j++){
        stream.push(bytes[j]);
        a=(a+bytes[j])%65521;b=(b+a)%65521;
      }
    }
    return stream.concat(be((b<<16)|a));
  }
  function encode({width,height,palette,index}){
    const depth=palette.length<=2?1:palette.length<=4?2:4;
    const stride=1+Math.ceil(width*depth/8);
    const rows=new Uint8Array(stride*height);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const bit=x*depth;
      rows[y*stride+1+(bit>>3)]|=index[y*width+x]<<(8-depth-(bit%8));
    }
    const header=[...be(width),...be(height),depth,3,0,0,0];
    return Uint8Array.from([137,80,78,71,13,10,26,10].concat(chunk('IHDR',header),
      chunk('PLTE',palette.flat()),chunk('IDAT',store(rows)),chunk('IEND',[])));
  }
  return {quantize,encode};
})();
if(typeof module!=='undefined')module.exports=Press;
