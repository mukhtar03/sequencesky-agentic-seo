(() => {
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const progress = $('#progress');
  const onScroll = () => { const max=document.documentElement.scrollHeight-innerHeight; progress.style.width=(max>0?scrollY/max*100:0)+'%'; };
  addEventListener('scroll',onScroll,{passive:true}); onScroll();
  const observer = new IntersectionObserver(entries => entries.forEach(entry => { if(entry.isIntersecting){entry.target.classList.add('visible');observer.unobserve(entry.target);} }),{threshold:.12});
  $$('.reveal').forEach(el=>observer.observe(el));
  const toggle=$('#mobileToggle'), menu=$('#mobileMenu');
  toggle?.addEventListener('click',()=>{menu.classList.toggle('open');toggle.textContent=menu.classList.contains('open')?'×':'☰';});
  $$('#mobileMenu a').forEach(a=>a.addEventListener('click',()=>{menu.classList.remove('open');toggle.textContent='☰';}));

  // Procedural 3D intelligence core. All geometry is generated locally; no model or image asset is downloaded.
  const canvas=$('#coreCanvas');
  if(canvas && window.THREE){
    const THREE=window.THREE; const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(34,1,.1,100);camera.position.set(0,0,8.5);
    const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;
    const root=new THREE.Group();scene.add(root);
    scene.add(new THREE.AmbientLight(0x9d83c5,1.15));
    const key=new THREE.PointLight(0xc49aff,42,20);key.position.set(3,3,4);scene.add(key);
    const cyan=new THREE.PointLight(0x63dfff,24,15);cyan.position.set(-3,-2,3);scene.add(cyan);
    const violet=new THREE.PointLight(0x7a39d0,35,15);violet.position.set(0,3,-3);scene.add(violet);
    const coreGeo=new THREE.IcosahedronGeometry(1.22,5);
    const coreMat=new THREE.MeshPhysicalMaterial({color:0x8b60c9,metalness:.48,roughness:.2,transmission:.25,thickness:1.4,clearcoat:1,clearcoatRoughness:.08,iridescence:.7,iridescenceIOR:1.7,emissive:0x24103c,emissiveIntensity:.65});
    const core=new THREE.Mesh(coreGeo,coreMat);root.add(core);
    const wire=new THREE.Mesh(new THREE.IcosahedronGeometry(1.29,2),new THREE.MeshBasicMaterial({color:0xd3b3ff,wireframe:true,transparent:true,opacity:.16}));root.add(wire);
    const inner=new THREE.Mesh(new THREE.IcosahedronGeometry(.72,3),new THREE.MeshPhysicalMaterial({color:0x291744,metalness:.3,roughness:.13,transmission:.35,transparent:true,opacity:.8,emissive:0x6c32a0,emissiveIntensity:.55}));root.add(inner);
    // Nested orbital paths
    const orbitGroup=new THREE.Group();root.add(orbitGroup);
    function makeOrbit(radius,tube,color,opacity,rotation){const mesh=new THREE.Mesh(new THREE.TorusGeometry(radius,tube,12,220),new THREE.MeshBasicMaterial({color,transparent:true,opacity}));mesh.rotation.set(...rotation);orbitGroup.add(mesh);return mesh;}
    makeOrbit(1.78,.006,0xb58aff,.55,[.8,.3,.2]);makeOrbit(2.05,.004,0x7cdbff,.42,[1.2,-.5,.5]);makeOrbit(1.55,.003,0xe4a6ff,.38,[.2,1,.9]);
    const particleGroup=new THREE.Group();root.add(particleGroup);
    const count=950, positions=new Float32Array(count*3), colors=new Float32Array(count*3);
    for(let i=0;i<count;i++){const r=1.35+Math.random()*1.2,theta=Math.random()*Math.PI*2,phi=Math.acos(2*Math.random()-1);positions[i*3]=r*Math.sin(phi)*Math.cos(theta);positions[i*3+1]=r*Math.sin(phi)*Math.sin(theta);positions[i*3+2]=r*Math.cos(phi);const c=new THREE.Color(Math.random()>.76?0x8be7ff:0xc69aff);colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;}
    const pgeo=new THREE.BufferGeometry();pgeo.setAttribute('position',new THREE.BufferAttribute(positions,3));pgeo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    const particles=new THREE.Points(pgeo,new THREE.PointsMaterial({size:.018,vertexColors:true,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));particleGroup.add(particles);
    const nodes=new THREE.Group();root.add(nodes);for(let i=0;i<18;i++){const a=i/18*Math.PI*2,rad=1.65+(i%3)*.12;const dot=new THREE.Mesh(new THREE.SphereGeometry(i%4===0?.045:.022,12,12),new THREE.MeshBasicMaterial({color:i%4===0?0x91eaff:0xd7b5ff}));dot.position.set(Math.cos(a)*rad,Math.sin(a)*rad*.72,Math.sin(a*2)*.6);nodes.add(dot);}
    const pointer={x:0,y:0};canvas.addEventListener('pointermove',e=>{const r=canvas.getBoundingClientRect();pointer.x=((e.clientX-r.left)/r.width-.5)*2;pointer.y=((e.clientY-r.top)/r.height-.5)*2;});canvas.addEventListener('pointerleave',()=>{pointer.x=0;pointer.y=0;});
    let frame=0,visible=true;const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const resize=()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};new ResizeObserver(resize).observe(canvas);resize();
    const io=new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible&&!reduce)animate();});io.observe(canvas);
    function animate(){if(!visible||reduce)return;frame=requestAnimationFrame(animate);const t=performance.now()*.00035;root.rotation.y+=(pointer.x*.18-root.rotation.y)*.018;root.rotation.x+=(-pointer.y*.13-root.rotation.x)*.018;core.rotation.y=t*.65;core.rotation.x=Math.sin(t*.7)*.13;wire.rotation.y=-t*.35;wire.rotation.x=t*.2;inner.rotation.y=-t*.8;inner.rotation.z=t*.3;orbitGroup.rotation.y=t*.32;orbitGroup.rotation.x=Math.sin(t*.5)*.12;particleGroup.rotation.y=-t*.12;nodes.rotation.y=t*.22;const pulse=1+Math.sin(t*2.4)*.018;core.scale.setScalar(pulse);renderer.render(scene,camera);}
    if(!reduce)animate();else renderer.render(scene,camera);
    document.addEventListener('visibilitychange',()=>{visible=!document.hidden;if(visible&&!reduce)animate();else cancelAnimationFrame(frame);});
  } else if(canvas){canvas.style.display='none';const stage=canvas.parentElement;stage.classList.add('no-webgl');}
})();
