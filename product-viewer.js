(() => {
  'use strict';

  const vertexSource = '#version 300 es\n' + [
    'in vec3 aPosition;',
    'in vec3 aNormal;',
    'uniform vec3 uCenter;',
    'uniform vec2 uOrbit;',
    'uniform vec3 uView;',
    'uniform float uRadius;',
    'out vec3 vNormal;',
    'out vec3 vCloth;',
    'out vec3 vView;',
    'vec3 orbit(vec3 p) {',
    '  float cy=cos(uOrbit.x), sy=sin(uOrbit.x), cx=cos(uOrbit.y), sx=sin(uOrbit.y);',
    '  vec3 yaw=vec3(p.x*cy + p.z*sy, p.y, p.z*cy - p.x*sy);',
    '  return vec3(yaw.x, yaw.y*cx-yaw.z*sx, yaw.y*sx+yaw.z*cx);',
    '}',
    'void main(){',
    '  vec3 p=orbit((aPosition-uCenter)/uRadius);',
    '  vNormal=orbit(aNormal);',
    '  vCloth=aPosition;',
    '  vView=vec3(0.,0.,uView.z)-p;',
    '  float depth=uView.z-p.z;',
    '  gl_Position=vec4(p.x*uView.x,p.y*uView.y,1.004*depth-.0802,depth);',
    '}'
  ].join('\n');

  const fragmentSource = '#version 300 es\n' + [
    'precision highp float;',
    'in vec3 vNormal;',
    'in vec3 vCloth;',
    'in vec3 vView;',
    'uniform vec3 uTint;',
    'uniform vec3 uMaterial;',
    'out vec4 color;',
    'float grain(vec2 p){',
    '  float fade=1.-smoothstep(.36,1.1,max(fwidth(p.x),fwidth(p.y)));',
    '  return sin(p.x)*sin(p.y)*fade;',
    '}',
    'void main(){',
    '  vec3 n=normalize(gl_FrontFacing?vNormal:-vNormal);',
    '  vec3 view=normalize(vView);',
    '  vec3 key=normalize(vec3(-.52,.76,1.));',
    '  vec3 fill=normalize(vec3(.85,.33,-.42));',
    '  float light=.71+.34*max(dot(n,key),0.)+.13*max(dot(n,fill),0.);',
    '  float spec=pow(max(dot(n,normalize(key+view)),0.),mix(100.,7.,uMaterial.x));',
    '  vec2 uv=vec2(vCloth.x+vCloth.z*.40,vCloth.y+vCloth.z*.26);',
    '  float fiber=0.;',
    '  if(uMaterial.y>.5 && uMaterial.y<1.5) fiber=grain(uv*3600.)*.075;',
    '  if(uMaterial.y>1.5 && uMaterial.y<2.5) fiber=grain(vec2(uv.x+uv.y,uv.y)*2200.)*.085;',
    '  if(uMaterial.y>2.5 && uMaterial.y<3.5) fiber=grain(uv*vec2(930.,1450.))*.13;',
    '  if(uMaterial.y>3.5 && uMaterial.y<4.5) fiber=grain(uv*vec2(3100.,2800.))*.052;',
    '  if(uMaterial.y>4.5) fiber=grain(uv*vec2(1170.,1390.))*.092;',
    '  float shine=spec*(.030+.08*uMaterial.z)*(1.-uMaterial.x*.64);',
    '  color=vec4(clamp(uTint*light*(1.+fiber)+vec3(shine),0.,1.),1.);',
    '}'
  ].join('\n');

  function buildProgram(gl) {
    const program=gl.createProgram();
    const shaders=[];
    try {
      for(const [type,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
        const shader=gl.createShader(type);
        shaders.push(shader);
        gl.shaderSource(shader,source);
        gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);
      }
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      return program;
    } catch (error) {
      gl.deleteProgram(program);
      throw error;
    } finally {
      for(const shader of shaders) gl.deleteShader(shader);
    }
  }

  const limit=(value,min,max)=>Math.min(max,Math.max(min,value));
  const poses={
    reset:[-.28,.15,1],front:[0,0,1],back:[Math.PI,0,1],top:[-.24,1.33,1]
  };

  function mount(canvas, initialModel, onContextLost) {
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true,premultipliedAlpha:true, powerPreference:'low-power'});
    if(!gl) throw Error('WebGL 2 is unavailable');
    const program=buildProgram(gl);
    const uniforms=Object.fromEntries(['uCenter','uOrbit','uView','uRadius','uTint','uMaterial'].map(name=>[name,gl.getUniformLocation(program,name)]));
    const location=['aPosition','aNormal'].map(name=>gl.getAttribLocation(program,name));
    const listeners=new AbortController();
    const opts={signal:listeners.signal};
    const pointers=new Map();
    let model,buffers=[],frame=0,closed=false;
    let [yaw,pitch,zoom]=poses.reset;

    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0,0,0,0);
    function buffer(surface) {
      const array=gl.createVertexArray();
      const parts=[];
      gl.bindVertexArray(array);
      [surface.positions,surface.normals,surface.indices].forEach((data,i)=>{
        const b=gl.createBuffer(), type=i===2?gl.ELEMENT_ARRAY_BUFFER:gl.ARRAY_BUFFER;
        if(!b) throw Error('Failed to create a WebGL buffer');
        parts.push(b);
        gl.bindBuffer(type,b);
        gl.bufferData(type,data,gl.STATIC_DRAW);
        if(i<2){
          gl.enableVertexAttribArray(location[i]);
          gl.vertexAttribPointer(location[i],3,gl.FLOAT,false,0,0);
        }
      });
      return {array,parts,count:surface.indices.length,type:surface.indices instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT};
    }
    function clearBuffers() {
      for (const {array,parts} of buffers){
        gl.deleteVertexArray(array);
        for(const b of parts)gl.deleteBuffer(b);
      }
      buffers=[];
    }
    function draw() {
      frame=0;
      if(closed) return;
      const rect=canvas.getBoundingClientRect();
      if(!rect.width || !rect.height) return;
      const dpi=Math.min(window.devicePixelRatio||1,1.65);
      const w=Math.max(1,Math.round(rect.width*dpi)),h=Math.max(1,Math.round(rect.height*dpi));
      if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform3fv(uniforms.uCenter,model.center);
      gl.uniform1f(uniforms.uRadius,model.radius);
      gl.uniform2f(uniforms.uOrbit,yaw,pitch);
      const aspect=w/h,focal=2.48*Math.min(1,aspect*1.13);
      gl.uniform3f(uniforms.uView,focal/aspect,focal,3.02/zoom);
      buffers.forEach(({array,count,type},i)=>{
        const s=model.surfaces[i];
        gl.uniform3fv(uniforms.uTint,s.color);
        gl.uniform3f(uniforms.uMaterial,s.roughness,s.fabric,s.metallic);
        gl.bindVertexArray(array);
        gl.drawElements(gl.TRIANGLES,count,type,0);
      });
      gl.bindVertexArray(null);
    }
    function schedule() {
      if(!closed&&!frame)frame=requestAnimationFrame(draw);
    }
    function setModel(next) {
      const sameShape=model?.surfaces[0].positions===next.surfaces[0].positions;
      if(!sameShape){
        clearBuffers();
        for(const surface of next.surfaces) buffers.push(buffer(surface));
      }
      model=next;
      schedule();
    }
    function move(x,y) {
      yaw=(yaw+x)% (2*Math.PI);
      pitch=limit(pitch+y,-1.48,1.48);
      schedule();
    }
    function scale(factor) {
      zoom=limit(zoom*factor,.69,2.23);
      schedule();
    }
    function pose(name) {
      if(!poses[name])return;
      [yaw,pitch,zoom]=poses[name];
      schedule();
    }

    const observer=typeof ResizeObserver==='function' ? new ResizeObserver(schedule) : null;
    function dispose() {
      if(closed) return;
      closed=true;
      listeners.abort();
      observer?.disconnect();
      if(frame)cancelAnimationFrame(frame);
      clearBuffers();
      gl.deleteProgram(program);
    }
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      dispose();
      onContextLost();
    },opts);
    canvas.addEventListener('pointerdown',event=>{
      if(event.button!==0 || pointers.size>=2)return;
      pointers.set(event.pointerId,event);
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add('grabbing');
    },opts);
    canvas.addEventListener('pointermove',event=>{
      const old=pointers.get(event.pointerId);
      if(!old) return;
      if(pointers.size===2){
        const other=[...pointers.values()].find(p=>p.pointerId!==event.pointerId);
        const distance=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
        scale(distance(event,other)/Math.max(5,distance(old,other)));
      } else {
        move((event.clientX-old.clientX)*.009,(event.clientY-old.clientY)*.009);
      }
      pointers.set(event.pointerId,event);
    },opts);
    for(const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,event=>{
      pointers.delete(event.pointerId);
      if(!pointers.size) canvas.classList.remove('grabbing');
    },opts);
    canvas.addEventListener('wheel',event=>{
      if(document.activeElement!==canvas) return;
      event.preventDefault();
      scale(Math.exp(-limit(event.deltaY,-160,160)*.003));
    },{...opts,passive:false});
    canvas.addEventListener('keydown',event=>{
      const key=event.key;
      if(key==='ArrowLeft') move(-.16,0);
      else if(key==='ArrowRight')move(.16,0);
      else if(key==='ArrowUp')move(0,-.14);
      else if(key==='ArrowDown')move(0,.14);
      else if(key==='+'||key==='=')scale(1.12);
      else if(key==='-')scale(1/1.12);
      else if(key==='Home')pose('reset');
      else return;
      event.preventDefault();
    },opts);
    if(observer)observer.observe(canvas);
    else window.addEventListener('resize',schedule,opts);
    try {setModel(initialModel);}
    catch(error){dispose();throw error;}
    return {setModel,pose,zoomIn:()=>scale(1.18),zoomOut:()=>scale(1/1.18),dispose};
  }

  window.valtorinoViewer={mount};
})();
