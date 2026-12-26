const K='#000',P='#fff',RED='#ff4b33',SKY='#3f9dff',SUN='#ffc62e',LEAF='#1fa463',LILAC='#ff8fd0',GREY='#8a8a8a';
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};const R=(a,b)=>a+(b-a)*rnd();
const F='font-family="Arial, Helvetica, sans-serif"';
const T=(x,y,s,t,o={})=>`<text x="${x}" y="${y}" font-size="${s}" ${F} font-weight="${o.w??700}" fill="${o.f??K}" text-anchor="${o.a??'start'}" letter-spacing="${o.ls??(s>60?-s*0.035:s>30?-0.5:0)}" ${o.x??''}>${t}</text>`;
const C=(x,y,r,f,x2='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${x2}/>`;
const L=(x1,y1,x2,y2,s,w,x='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${s}" stroke-width="${w}" stroke-linecap="round" ${x}/>`;
const PA=(d,f='none',x='')=>`<path d="${d}" fill="${f}" ${x}/>`;
const G=(t,...c)=>`<g transform="${t}">${c.join('')}</g>`;
const RR=(x,y,w,h,r,f,x2='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${x2}/>`;
// top row, the same everywhere: a name, and two round buttons
const nav=(name,ink,bg)=>T(56,76,30,name,{f:ink})+C(1290,66,30,'none',`stroke="${ink}" stroke-width="3"`)+C(1282,60,5,ink)+C(1299,58,5,ink)+C(1290,75,5,ink)+PA('M1282 60L1290 75L1299 58','none',`stroke="${ink}" stroke-width="2.5"`)+C(1364,66,30,ink)+L(1352,66,1376,66,bg,4)+L(1364,54,1364,78,bg,4);
// a soft liquid neck between two bubbles: a = how wide it starts, w = how thick in the middle
const neck=(x1,y1,r1,x2,y2,r2,a,w,f)=>{const t=Math.atan2(y2-y1,x2-x1),d=Math.hypot(x2-x1,y2-y1),c=Math.cos(t),s=Math.sin(t),M=(u,v)=>(x1+c*u-s*v).toFixed(1)+' '+(y1+s*u+c*v).toFixed(1);
 const b=Math.min(1.1,Math.asin(Math.min(.9,r1*Math.sin(a)/r2*1.15))),A=[r1*Math.cos(a),r1*Math.sin(a)],B=[d-r2*Math.cos(b),r2*Math.sin(b)],g=(B[0]-A[0]),mx=A[0]+g*.5;
 const h1=Math.max(0,(A[1]-w)/Math.cos(a))*.8,h2=Math.max(0,(B[1]-w)/Math.cos(b))*.8,half=(k)=>[[A[0]+Math.sin(a)*h1,k*(A[1]-Math.cos(a)*h1)],[A[0]+g*.3,k*w],[mx,k*w],[A[0]+g*.7,k*w],[B[0]-Math.sin(b)*h2,k*(B[1]-Math.cos(b)*h2)],[B[0],k*B[1]]];
 const p=half(1),q=half(-1),z=v=>M(v[0],v[1]);
 return PA('M'+M(A[0],A[1])+'C'+[p[0],p[1],p[2]].map(z)+'C'+[p[3],p[4],p[5]].map(z)+'L'+z(q[5])+'C'+[q[4],q[3],q[2]].map(z)+'C'+[q[1],q[0]].map(z)+','+M(A[0],-A[1])+'Z',f)};
const arc=(x,y,r,p,s,w)=>{const a=-Math.PI/2+p*2*Math.PI;return PA(`M${x} ${y-r}A${r} ${r} 0 ${p>.5?1:0} 1 ${x+r*Math.cos(a)} ${y+r*Math.sin(a)}`,'none',`stroke="${s}" stroke-width="${w}" stroke-linecap="round"`)};
// triangles between points, for folded paper
function tri(pts){const S=[[-9999,-9999],[9999,-9999],[0,9999]],v=[...pts,...S],n=pts.length;let t=[[n,n+1,n+2]];const cc=([a,b,c])=>{const[ax,ay]=v[a],[bx,by]=v[b],[cx,cy]=v[c],d=2*(ax*(by-cy)+bx*(cy-ay)+cx*(ay-by)),A=ax*ax+ay*ay,B=bx*bx+by*by,Q=cx*cx+cy*cy,x=(A*(by-cy)+B*(cy-ay)+Q*(ay-by))/d,y=(A*(cx-bx)+B*(ax-cx)+Q*(bx-ax))/d;return[x,y,(ax-x)**2+(ay-y)**2]};
 for(let i=0;i<n;i++){const bad=t.filter(q=>{const[x,y,r]=cc(q);return(v[i][0]-x)**2+(v[i][1]-y)**2<r});const e={};bad.forEach(q=>[[0,1],[1,2],[2,0]].forEach(([a,b])=>{const k=[q[a],q[b]].sort((m,o)=>m-o).join();e[k]=(e[k]||0)+1}));t=t.filter(q=>!bad.includes(q));Object.keys(e).forEach(k=>{if(e[k]===1)t.push([...k.split(',').map(Number),i])})}
 return t.filter(q=>q.every(i=>i<n))}
const hex=(c,k)=>{const n=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));return'rgb('+n.map(q=>Math.round(k<1?q*k:q+(255-q)*(k-1))).join()+')'};
// a crumpled sheet: facets lit from the top left
function facets(pts,z,col,lo=.74,hi=1.06){return tri(pts).map(([a,b,c])=>{const A=[...pts[a],z[a]],B=[...pts[b],z[b]],D=[...pts[c],z[c]],u=[0,1,2].map(i=>B[i]-A[i]),w=[0,1,2].map(i=>D[i]-A[i]);let n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];const l=Math.hypot(...n);n=n.map(q=>q/l*(n[2]<0?-1:1));const s=n[0]*-.45+n[1]*-.55+n[2]*.7;const f=hex(col,lo+(hi-lo)*Math.max(0,Math.min(1,(s+.1)/1.05)));return`<polygon points="${[A,B,D].map(q=>q[0].toFixed(1)+','+q[1].toFixed(1)).join(' ')}" fill="${f}" stroke="${f}" stroke-width="1.2" stroke-linejoin="round"/>`}).join('')}
function ball(x,y,r,col,n=70){const p=[],z=[];for(let i=0;i<22;i++){const a=i/22*2*Math.PI,q=r*R(.88,1.06);p.push([x+q*Math.cos(a),y+q*Math.sin(a)]);z.push(0)}for(let i=0;i<n;i++){const a=R(0,6.28),q=r*.9*Math.sqrt(rnd());p.push([x+q*Math.cos(a),y+q*Math.sin(a)]);z.push(Math.sqrt(Math.max(0,r*r-q*q))*R(.55,1.15))}return facets(p,z,col)}
const staple=(x,y,a=0)=>G(`translate(${x} ${y}) rotate(${a})`,RR(-23,-1,46,8,3,'rgba(0,0,0,.28)'),RR(-23,-4,46,7,3,'#c9ccd1'),RR(-21,-3.2,42,2,1,'#fff'));
const leaf=(x,y,a,s,f,x2='')=>G(`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a*57.3).toFixed(0)}) scale(${s.toFixed(2)})`,PA('M0 0C8 -11 24 -11 34 0C24 11 8 11 0 0Z',f,x2));
// one limb of a tree, tapering as it goes
function limb(o,x,y,a,len,w,depth,f,bare){const n=7;let px=x,py=y;const bend=R(-.09,.09);for(let i=1;i<=n;i++){a+=bend/1.6+R(-.05,.05)-(Math.cos(a)*.012);const nx=px+Math.cos(a)*len/n,ny=py+Math.sin(a)*len/n;o.wood.push(L(px.toFixed(1),py.toFixed(1),nx.toFixed(1),ny.toFixed(1),K,(w*(1-.36*i/n)).toFixed(1)));px=nx;py=ny;if(!bare&&depth<2&&rnd()<.75)o.leaf.push(leaf(px,py,a+R(-1.5,1.5),R(.6,1.05),f))}
 if(depth<=0){if(!bare)for(let i=0;i<3;i++)o.leaf.push(leaf(px,py,a+R(-1.1,1.1),R(.75,1.2),f));return}
 const k=depth>2?2:rnd()<.45?3:2;for(let i=0;i<k;i++)limb(o,px,py,a+(k===2?(i?1:-1)*R(.25,.55):(i-1)*R(.4,.6)),len*R(.66,.84),w*.62,depth-1,f,bare)}
const show=o=>o.wood.join('')+o.leaf.join('');
