// Nacht über der Neustadt für das „Hütchenspiel“: ruhiger Himmel, Hochhäuser mit wenigen warmen Fenstern, Lichterketten der Flugautos.
// Bewusst zurückhaltend, damit Becher und Bühne im Mittelpunkt stehen.
import * as THREE from 'three';

const zufall = a=>()=>{ a = (a + 0x6D2B79F5)|0; let t = Math.imul(a ^ (a>>>15), 1|a); t = (t + Math.imul(t ^ (t>>>7), 61|t)) ^ t; return ((t ^ (t>>>14))>>>0)/4294967296; };
const DUNST = '#2a1b52';

export function nachtstadt(scene){
  const rnd = zufall(2099), R = (a,b)=>a+(b-a)*rnd(), group = new THREE.Group(); scene.add(group);
  scene.fog = new THREE.FogExp2(DUNST, 0.0024);
  // Himmel: tiefes Blau, violetter Schein am Horizont, Sterne
  const himmelMat = new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, fog:false, uniforms:{ uTime:{value:0} },
    vertexShader:`varying vec3 vD; void main(){ vD=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader:`varying vec3 vD; uniform float uTime; float h2(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
      void main(){ vec3 d=normalize(vD); float h=d.y, seite=.5+.5*sin(atan(d.z,d.x)*2.+.8);
        vec3 c=mix(vec3(.028,.014,.080),vec3(.006,.008,.034),smoothstep(.1,.75,h));
        c=mix(mix(vec3(.20,.045,.17),vec3(.07,.055,.24),seite),c,smoothstep(-.06,.34,h)); c=mix(c,vec3(.022,.012,.06),smoothstep(-.02,-.3,h));
        vec2 g=vec2(atan(d.z,d.x)*70.,h*110.), id=floor(g), f=fract(g)-.5; float z=h2(id); float st=step(.972,z)*smoothstep(.16,.0,length(f-(vec2(h2(id+7.),h2(id+3.))-.5)*.6))*smoothstep(.12,.45,h);
        c+=st*vec3(.8,.85,1.)*(.55+.45*sin(uTime*(.6+z)+z*90.))*.9; gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const himmel = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), himmelMat); himmel.renderOrder = -10; scene.add(himmel);

  // Hochhäuser: zwei bis drei Stufen, eine Instanz-Geometrie
  const GRUND = -230, teile = [];
  for(let i=0;i<330;i++){
    const a = rnd()*Math.PI*2, d = 62+Math.pow(rnd(),1.25)*520, nah = 1-THREE.MathUtils.smoothstep(d,62,240);
    let oben = nah>0.3 ? R(-52,-9)-nah*16 : R(-40,24)+(1-nah)*R(0,70); if(rnd()<0.07 && d>190) oben += R(40,110);
    const w = R(13,25)*(d>280 ? 1.5 : 1), t = R(13,25)*(d>280 ? 1.5 : 1), dreh = Math.round(rnd()*3)*Math.PI/2+R(-0.12,0.12)+a*0, x = Math.cos(a)*d, z = Math.sin(a)*d, saat = rnd();
    const stufen = 1+(rnd()*2.6|0); let h = oben, k = 1-0.2*(stufen-1);
    for(let s=0;s<stufen;s++){ teile.push([x,z,w*k,t*k,h,dreh,saat]); h -= R(9,26); k += 0.2; }
  }
  const hausMat = new THREE.ShaderMaterial({ fog:true, uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime:{value:0} }]),
    vertexShader:`attribute float aSaat; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vG; varying float vS;
      #include <fog_pars_vertex>
      void main(){ vS=aSaat; vL=position; vN=normal; vG=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vG; varying float vS; uniform float uTime;
      #include <common>
      #include <fog_pars_fragment>
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){
        float dach=step(.5,vN.y), oben=(.5-vL.y)*vG.y; bool xs=abs(vN.x)>.5; float u=(xs ? vL.z : vL.x)*(xs ? vG.z : vG.x), breit=(xs ? vG.z : vG.x)*.5;
        vec3 grund=mix(vec3(.016,.014,.050),vec3(.034,.022,.080),vS)*(xs ? 1.25 : .85);
        vec2 zl=vec2(u/1.5,oben/3.2), id=floor(zl), f=fract(zl), fw=fwidth(zl); float weit=smoothstep(.25,.9,max(fw.x,fw.y));
        float fe=smoothstep(.10,.10+fw.x,f.x)*smoothstep(.90,.90-fw.x,f.x)*smoothstep(.32,.32+fw.y,f.y)*smoothstep(.78,.78-fw.y,f.y);
        float etage=h2(vec2(id.y,vS*91.)), an=step(.74,h2(id+vS*57.))*step(.25,etage)+step(.95,etage);
        vec3 wf=mix(vec3(1.,.62,.32),vec3(.62,.72,1.),step(.62,h2(vec2(vS*13.,floor(id.y/7.)))));
        vec3 c=grund+wf*(fe*min(an,1.)*(.30+.5*h2(id*1.3)))*(1.-weit)+wf*weit*.055;
        c+=grund*.8*smoothstep(.5,.0,abs(fract(u/6.)-.5)*6.);
        float kante=smoothstep(.45+fwidth(oben),.45,abs(oben-1.2)), eck=smoothstep(.22+fwidth(u),.22,breit-abs(u)); vec3 nl=vS<.33 ? vec3(1.,.55,.22) : vS<.66 ? vec3(1.,.16,.45) : vec3(.25,.45,1.);
        c+=nl*(kante*step(.45,fract(vS*7.))*.8+eck*step(.72,fract(vS*17.))*.35*smoothstep(90.,0.,oben));
        c=mix(c,mix(grund*1.5,nl*.10,step(.45,fract(vS*7.))),dach); c*=mix(.45,1.,smoothstep(-190.,-20.,vW.y));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  const geo = new THREE.BoxGeometry(1,1,1), saat = new Float32Array(teile.length), haus = new THREE.InstancedMesh(geo, hausMat, teile.length), o = new THREE.Object3D();
  teile.forEach(([x,z,w,t,h,dreh,s],i)=>{ o.position.set(x,(h+GRUND)/2,z); o.rotation.y = dreh; o.scale.set(w,h-GRUND,t); o.updateMatrix(); haus.setMatrixAt(i,o.matrix); saat[i] = s; });
  geo.setAttribute('aSaat', new THREE.InstancedBufferAttribute(saat,1)); haus.frustumCulled = false; group.add(haus);
  const grund = new THREE.Mesh(new THREE.CircleGeometry(1400,48), new THREE.MeshBasicMaterial({ color:'#130b2c' })); grund.rotation.x = -Math.PI/2; grund.position.y = GRUND; group.add(grund);

  // Flugautos: Lichtpunkte auf festen Bahnen
  const AUTOS = 150, bahnen = Array.from({ length:9 }, ()=>({ r:R(50,210), y:R(-46,-10), v:R(5,11)*(rnd()<0.5 ? 1 : -1), kipp:R(-0.05,0.05) })), autos = Array.from({ length:AUTOS }, (_,i)=>({ b:bahnen[i%9], a:rnd()*Math.PI*2 }));
  const pos = new Float32Array(AUTOS*3), farbe = new Float32Array(AUTOS*3); autos.forEach((c,i)=>farbe.set(c.b.v>0 ? [1.6,1.25,0.85] : [1.7,0.22,0.3], i*3));
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos,3)); pg.setAttribute('color', new THREE.BufferAttribute(farbe,3));
  const punkte = new THREE.Points(pg, new THREE.PointsMaterial({ size:1.1, vertexColors:true, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending })); punkte.frustumCulled = false; group.add(punkte);

  return { group, update(t){
    himmelMat.uniforms.uTime.value = t;
    autos.forEach((c,i)=>{ const a = c.a+t*c.b.v/c.b.r; pos[i*3] = Math.cos(a)*c.b.r; pos[i*3+1] = c.b.y+Math.sin(a)*c.b.r*c.b.kipp; pos[i*3+2] = Math.sin(a)*c.b.r; }); pg.attributes.position.needsUpdate = true;
  } };
}
