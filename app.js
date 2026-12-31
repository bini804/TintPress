'use strict';
const $=id=>document.getElementById(id);
const canvas=$('source'), ctx=canvas.getContext('2d');
let worker, current, revision=0, inputVersion=0;
function reset(message){
  revision++;
  if(worker)worker.terminate();
  if(current)URL.revokeObjectURL(current.url);
  current=null;
  $('trials').textContent='';
  $('output').removeAttribute('src');
  $('output').hidden=true;
  $('inks').textContent=$('results').textContent='';
  $('save').disabled=$('palette').disabled=true;
  $('status').textContent=message;
}
function hex(color){return '#'+color.map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();}
function build(optimize=false){
  inputVersion++;
  reset('Preparing indexed image…');
  const rev=revision;
  const {width,height}=canvas;
  $('size').textContent=width+' × '+height;
  const rgba=ctx.getImageData(0,0,width,height).data;
  try{
    worker=new Worker('worker.js');
    worker.onerror=()=>reset('Worker unavailable. Start the server in the README.');
    worker.onmessage=({data})=>{
      if(rev!==revision)return;
      if(data.error){
        reset(data.error);
        if(optimize)$('trials').textContent=data.error;
        return;
      }
      if(data.progress){
        $('trials').textContent='Evaluated up to '+data.progress+' colours…';
        return;
      }
      if(data.trials){
        $('count').value=data.count;
        $('trials').innerHTML=data.trials.map(r=>'<div class="'+(r.count===data.count?'winner':'')+'"><b>'+
          r.count+' max'+(r.count===data.count?' · selected':'')+'</b>'+
          (r.bytes/1024).toFixed(1)+' KiB · error '+r.error.toFixed(2)+'</div>').join('');
      }
      const url=URL.createObjectURL(new Blob([data.png],{type:'image/png'}));
      current={url,palette:data.palette};
      $('output').onerror=()=>{if(rev===revision)reset('Could not decode the PNG.');};
      $('output').onload=()=>{
        if(rev!==revision)return;
        $('output').hidden=false;
        for(const rgb of data.palette){
          const tile=document.createElement('div'),swatch=document.createElement('span');
          swatch.style.background=hex(rgb);
          tile.append(swatch,hex(rgb));
          $('inks').append(tile);
        }
        const raw=width*height*3;
        const stats={'PNG size':(data.png.length/1024).toFixed(1)+' KiB',
          'vs raw RGB':(100*(data.png.length/raw-1)).toFixed(1)+'%',
          'RGB error (RMSE)':data.rmse.toFixed(2)};
        $('results').innerHTML=Object.entries(stats).map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('');
        $('status').textContent='Decoded '+data.palette.length+' colours. Drag the slider to inspect edges and gradients.';
        $('save').disabled=$('palette').disabled=false;
      };
      $('output').src=url;
    };
    const budget=optimize?Number($('budget').value):undefined;
    worker.postMessage({width,height,rgba,budget,count:+$('count').value,dither:$('dither').checked},[rgba.buffer]);
  }catch(e){reset('Open this app using the local HTTP server.');}
}
function sample(){
  inputVersion++;
  canvas.width=900;canvas.height=520;
  const sky=ctx.createLinearGradient(0,0,0,350);
  sky.addColorStop(0,'#472877');sky.addColorStop(.48,'#db7095');sky.addColorStop(1,'#ffc684');
  ctx.fillStyle=sky;ctx.fillRect(0,0,900,520);
  ctx.fillStyle='#ffe697';ctx.beginPath();ctx.arc(595,196,107,0,2*Math.PI);ctx.fill();
  function polygon(fill,points){
    ctx.beginPath();
    for(const p of points)ctx.lineTo(...p);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  }
  polygon('#915487',[[0,150],[140,210],[324,99],[498,227],[570,185],[730,255],[850,130],[900,202],[900,340],[0,340]]);
  polygon('#523579',[[0,126],[170,273],[310,212],[455,300],[649,250],[743,264],[900,190],[900,332],[0,332]]);
  const water=ctx.createLinearGradient(0,300,0,520);
  water.addColorStop(0,'#ffae84');water.addColorStop(1,'#604198');
  ctx.fillStyle=water;ctx.fillRect(0,300,900,220);
  for(let i=0;i<35;i++){
    ctx.fillStyle=i%3?'#ffce8b':'#ffe694';
    ctx.fillRect(539+Math.sin(i*6.72)*65,304+i*5,30+(i*47)%105,2);
  }
  polygon('#211943',[[0,290],[200,323],[296,399],[460,468],[575,520],[0,520]]);
  polygon('#211943',[[900,313],[761,376],[716,460],[607,520],[900,520]]);
  for(const [x,y,h] of [[31,360,220],[95,405,325],[153,410,180],[220,432,228],[278,454,127],[341,490,154],[825,436,221],[873,412,300],[754,485,129]]){
    ctx.fillStyle='#211943';ctx.fillRect(x-4,y-h,8,h);
    for(let k=0;k<5;k++){
      const radius=h*(.068+k*.023),cy=y-h+k*h*.13;
      polygon('#211943',[[x,cy],[x-radius,cy+h*.31],[x+radius,cy+h*.31]]);
    }
  }
  for(const [x,y] of [[340,80],[391,101],[430,58]]){
    ctx.strokeStyle='#2b1c4c';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x-14,y);
    ctx.quadraticCurveTo(x-5,y-1,x,y+7);ctx.quadraticCurveTo(x+7,y-1,x+15,y);ctx.stroke();
  }
  build();
}
$('file').onchange=async()=>{
  const file=$('file').files[0];
  $('file').value='';
  if(!file)return;
  const id=++inputVersion;
  reset('Decoding local image…');
  if(file.size>12*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))
    return reset('Select a PNG, JPEG or WebP up to 12 MiB. Previous canvas retained.');
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();image.src=url;await image.decode();
    if(id!==inputVersion)return;
    const scale=Math.min(1,1200/image.naturalWidth,1000/image.naturalHeight);
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    build();
  }catch(e){if(id===inputVersion)reset('Image decoding failed. Try another file.');}
  finally{URL.revokeObjectURL(url);}
};
$('wipe').oninput=()=>{
  $('divider').style.left=$('wipe').value+'%';
  $('output').style.clipPath='inset(0 0 0 '+$('wipe').value+'%)';
};
$('apply').onclick=()=>build();
$('fit').onclick=()=>build(true);
$('budget').oninput=()=>{
  if($('trials').textContent)reset('Budget changed. Compare again.');
};
$('count').onchange=$('dither').onchange=()=>reset('Settings changed. Rebuild to update the export.');
$('demo').onclick=sample;
function save(url,name){
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
}
$('save').onclick=()=>save(current.url,'indexed.png');
$('palette').onclick=()=>{
  const lines=current.palette.map(c=>c.join(' ')+' '+hex(c));
  const url=URL.createObjectURL(new Blob([['GIMP Palette','Name: TintPress','#',...lines,''].join('\n')]));
  save(url,'tintpress.gpl');setTimeout(()=>URL.revokeObjectURL(url),1000);
};
sample();
