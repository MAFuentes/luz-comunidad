'use strict';
const money = n => n.toLocaleString('es-ES',{style:'currency',currency:'EUR'});
const fmt = (n, digits=1) => n.toLocaleString('es-ES',{maximumFractionDigits:digits});
const sum = xs => xs.reduce((a,b)=>a+b,0);
const dot = (a,b) => sum(a.map((v,i)=>v*b[i]));
const $ = id => document.getElementById(id);
const escapeHTML = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date = s => s.split('-').reverse().join('/');
const dateRange = b => date(b.start)+' – '+date(b.end);
let selected=0;
function estimate(b,m){
  const energy=dot(b.k,m.e), power=dot(b.p,m.p)*b.days;
  const social=m.b==null?b.bono:m.b*b.days;
  const extra=m.extra*b.days;
  // Preserve the invoice's other lines and rounding. Substitute the supply base and its taxes.
  const difference=(energy+power+social-b.energy-b.power-b.bono)*1.0511269632+extra;
  return {energy,power,total:Math.round((b.total+difference*(1+b.iva))*100)/100};
}
function reason(offer,g,allow){
  if(!offer.model)return offer.reason || 'Pendiente de precios completos, curva horaria o validación de las condiciones.';
  const [min,max,low,high]=offer.bounds;
  if(g.bills.some(b=>{const k=Math.max(...b.p);return (min!=null&&k<min)||(max!=null&&k>max)}))return 'Potencia fuera de los límites de la oferta.';
  const annual=g.annualConsumption?.total ?? sum(g.bills.map(b=>sum(b.k)))*365/sum(g.bills.map(b=>b.days));
  if((low!=null&&annual<low)||(high!=null&&annual>high))return 'Consumo anual fuera de los límites publicados.';
  if(!allow&&!offer.admit.startsWith('Admite'))return 'Pendiente de confirmar si admite el titular.';
  return '';
}
function offerInfo(o){
 const link=/^https?:\/\//i.test(o.url)?'<a href="'+escapeHTML(o.url)+'" target="_blank" rel="noopener noreferrer">Consultar ficha original ↗</a>':'';
 return '<p>'+escapeHTML(o.admit)+' · '+escapeHTML(o.conditions)+'</p><p>'+escapeHTML(o.valid)+'</p><p>'+escapeHTML(o.terms)+'</p>'+link;
}
function render(){
 const g=DATA.supplies[selected], chosen=$('period').value;
 const bills=chosen==='all'?g.bills:[g.bills[Number(chosen)]];
 const current=sum(bills.map(b=>b.total)),days=sum(bills.map(b=>b.days));
 const offers=DATA.offers[g.tag].filter(o=>!o.supplies||o.supplies.includes(g.name)),rank=[],other=[];
 const annual=g.annualConsumption;
 const annualInfo=annual
   ? '<p class="notice"><strong>Consumo anual de Jorge · '+fmt(annual.total,0)+' kWh</strong><br><small>'+
     annual.periods.map((kwh,i)=>'P'+(i+1)+' '+fmt(kwh,2)+' kWh').join(' · ')+' · '+date(annual.date)+'</small></p>'
   : '';
 for(const o of offers){
   const why=reason(o,g,$('conditional').checked);
   if(why){other.push({o,why});continue;}
   const values=bills.map(b=>estimate(b,o.model));
   const cost=sum(values.map(v=>v.total));
   rank.push({o,cost,delta:current-cost,energy:sum(values.map(v=>v.energy)),power:sum(values.map(v=>v.power))});
 }
 rank.sort((a,b)=>a.cost-b.cost);
 const best=rank[0], change=best&&best.delta>0, save=change?best.delta:0;
 $('title').textContent=g.name;
 $('tag').textContent=g.tag;
 $('info').textContent=g.company+' · '+g.bills[0].p.map(v=>fmt(v,2)).join(' / ')+' kW';
 const delta=x=>'<b class="num '+(x>=0?'save':'loss')+'">'+'<span class="metric-label">Ahorro</span>'+(x>0?'+':'')+money(x)+'</b>';
 const ranking=rank.map(x=>'<details class="offer"><summary><span><b>'+escapeHTML(x.o.name)+'</b><small>'+escapeHTML(x.o.company)+(x.o.source?' · Propuesta de '+escapeHTML(x.o.source):'')+'</small></span><span class="num">'+'<span class="metric-label">Coste total</span>'+money(x.cost)+'</span>'+delta(x.delta)+'</summary><p>Energía '+money(x.energy)+' · Potencia '+money(x.power)+' (antes de impuestos).</p><p>'+escapeHTML(x.o.model.note)+'</p>'+offerInfo(x.o)+'</details>').join('');
 const missing=other.map(({o,why})=>'<details><summary>'+escapeHTML(o.company)+' · '+escapeHTML(o.name)+'</summary><p><b>'+escapeHTML(why)+'</b></p>'+offerInfo(o)+'</details>').join('');
 const summary=change?best.o.name:'Mantener el contrato de referencia';
 const holder=change?best.o.company+(best.o.admit.startsWith('Admite')?'':' · Admisión pendiente'):g.company;
 $('out').innerHTML='<div class="hero"><small>Opción de menor coste en el periodo</small><h2>'+escapeHTML(summary)+'</h2><span>'+escapeHTML(holder)+'</span><div class="metrics"><div><span>Pagado en facturas</span><strong>'+money(current)+'</strong></div><div><span>Coste estimado</span><strong>'+money(current-save)+'</strong></div><div><span>Ahorro · '+fmt(100*save/current)+' %</span><strong>'+money(save)+'</strong></div></div></div>'+
 '<p class="notice">'+bills.length+' factura'+(bills.length===1?'':'s')+' · '+days+' días · '+fmt(sum(bills.map(b=>sum(b.k))))+' kWh · '+date(bills[0].start)+' – '+date(bills.at(-1).end)+'.'+(g.bills.length===1?' Solo hay un mes de historial para este suministro.':'')+'</p>'+
 annualInfo+'<div class="card"><div class="row"><h3>Ofertas comparadas</h3><small>'+rank.length+' de '+offers.length+' fichas</small></div><div class="rankhead head"><span>Tarifa y comercializadora</span><span class="num">Coste total</span><span class="num">Ahorro</span></div>'+ranking+'</div>'+
 '<details class="card notes"><summary>Facturas y método de cálculo</summary><p>Referencia: '+escapeHTML(g.company)+' · '+escapeHTML(g.plan)+'. Catálogo consultado el 21/11/2026 y propuestas de Jorge del 30/11/2026. Se mantienen el consumo y las potencias de cada factura. La diferencia de energía, potencia y bono social lleva impuesto eléctrico del 5,11269632 % e IVA de la factura. Las cuotas de servicios llevan IVA. Se conservan el alquiler y los demás conceptos históricos. Las devoluciones de depósitos se excluyen.</p><p>El resultado cubre los días seleccionados. Para comprobar los límites de consumo se usa el dato anual de Jorge cuando está disponible. Si falta, se extrapola el historial completo a 365 días. Consulta los requisitos y la permanencia antes de cambiar.</p>'+
 bills.map(b=>'<p>'+dateRange(b)+' · '+money(b.total)+'<br><small>Consumo por periodo (P1 en adelante): '+b.k.map(v=>fmt(v)).join(' / ')+' kWh. Energía '+money(b.energy)+' · Potencia '+money(b.power)+'.</small></p>').join('')+'</details>'+
 '<details class="card notes"><summary>Ofertas fuera de la clasificación ('+other.length+')</summary><div class="catalog">'+missing+'</div></details>';
}
function selectSupply(index){
 selected=index;
 $('mobile-supply').value=String(index);
 document.querySelectorAll('.supply').forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
 const bills=DATA.supplies[index].bills;
 $('period').innerHTML='<option value="all">Todo el historial</option>'+bills.map((b,i)=>'<option value="'+i+'">'+dateRange(b)+'</option>').join('');
 render();
}
$('nav').innerHTML='<h3>Mis suministros · 7</h3>'+DATA.supplies.map(g=>'<button class="supply"><strong>'+escapeHTML(g.name)+'</strong><small>'+g.tag+'</small></button>').join('');
document.querySelectorAll('.supply').forEach((button,i)=>button.addEventListener('click',()=>selectSupply(i)));
$('mobile-supply').innerHTML=DATA.supplies.map((g,i)=>'<option value="'+i+'">'+escapeHTML(g.name)+' · '+escapeHTML(g.tag)+'</option>').join('');
$('mobile-supply').addEventListener('change',event=>selectSupply(Number(event.target.value)));
$('period').addEventListener('change',render);
$('conditional').addEventListener('change',render);
selectSupply(0);
