(function(){
var BT={},NW={},KEY="alerts_v1",AL=[];
try{AL=JSON.parse(localStorage.getItem(KEY))||[]}catch(e){}
function save(){try{localStorage.setItem(KEY,JSON.stringify(AL))}catch(e){}}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return"&#"+c.charCodeAt(0)+";"})}
var box=document.createElement("div");box.setAttribute("role","alert");
box.style.cssText="position:fixed;bottom:0;left:0;right:0;z-index:20;background:Canvas;color:CanvasText;border-top:2px solid var(--up);padding:12px 12px calc(12px + env(safe-area-inset-bottom));display:none";
box.onclick=function(){box.style.display="none";box.innerHTML=""};document.body.appendChild(box);
function ring(tk,price){AL=AL.filter(function(a){
 if(a.tk!==tk||(a.up?price<a.p:price>a.p))return true;
 box.innerHTML+="<div>🔔 "+esc(tk)+" وصل "+price+" (هدفك "+a.p+") — اضغط للإغلاق</div>";box.style.display="block";return false});save()}
function check(){if(document.hidden)return;AL.forEach(function(a){
 var i=S.findIndex(function(x){return x[1]===a.tk});if(i<0)return;
 fetch(WORKER+"/intraday?t="+encodeURIComponent(S[i][2]==="uae"?a.tk+".AE":a.tk)).then(function(r){return r.ok?r.json():null})
 .then(function(j){if(j)ring(a.tk,j.bars.c[j.bars.c.length-1])}).catch(function(){})})}
var IN='style="font:inherit;width:100%;padding:8px;margin:4px 0;box-sizing:border-box"';
function extra(){
 var tk=S[sel][1],last=data[sel].p[data[sel].p.length-1],el=document.createElement("div"),b=BT[tk]&&BT[tk][hz],h="<h2>دقة الاحتمال تاريخياً</h2>";
 if(b&&b[0]){var acc=Math.round(b[1]/b[0]*100),base=Math.round(b[2]/b[0]*100),naive=Math.max(base,100-base);
  h+="<div>أصاب الاتجاه <b>"+acc+"%</b> من "+b[0]+" إشارة. التخمين الثابت لنفس الاتجاه: "+naive+"%.</div><div class='tk'>"+(b[0]<30?"العينة صغيرة ولا تكفي للحكم.":acc>naive+5?"أفضل من التخمين الثابت في هذه العينة، وهذا لا يضمن المستقبل.":"لا يظهر تفوق واضح على التخمين الثابت.")+"</div>"}
 else h+="<div class='tk'>لا توجد بيانات اختبار كافية.</div>";
 h+="<h2>الأخبار</h2>"+((NW[tk]||[]).map(function(n){return/^https:/.test(n.u)?'<p><a target="_blank" rel="noopener" href="'+esc(n.u)+'">'+esc(n.t)+'</a></p>':""}).join("")||"<div class='tk'>لا توجد أخبار حديثة.</div>");
 h+="<h2>تنبيه السعر</h2><input "+IN+" id='alp' type='number' step='any' placeholder='السعر المستهدف'><button id='alb'>أضف تنبيه</button><div class='tk' id='all'></div><div class='tk'>يعمل فقط والصفحة مفتوحة على هذا الجهاز.</div>";
 h+="<h2>حاسبة الصفقة (شراء)</h2>"+[["cap","رأس المال ("+S[sel][3]+")",""],["rk","المخاطرة %",1],["en","سعر الدخول",last],["st","وقف الخسارة",""]].map(function(x){return"<label>"+x[1]+"<input "+IN+" id='"+x[0]+"' type='number' step='any' value='"+x[2]+"'></label>"}).join("")+"<div id='res'></div>";
 el.innerHTML=h;DET.appendChild(el);
 function q(i){return el.querySelector("#"+i)}
 function mine(){q("all").textContent=AL.filter(function(a){return a.tk===tk}).map(function(a){return(a.up?"فوق ":"تحت ")+a.p}).join("، ")}
 q("alb").onclick=function(){var p=+q("alp").value;if(p>0){AL.push({tk:tk,p:p,up:p>last});save();mine();check()}};mine();
 el.oninput=function(){var c=+q("cap").value,r=+q("rk").value,e=+q("en").value,s=+q("st").value;
  if(!(c>0&&r>0&&e>0&&s>0&&s<e)){q("res").textContent=s>=e&&e>0?"وقف الخسارة لازم يكون أقل من الدخول.":"";return}
  var n=Math.floor(Math.min(c*r/100/(e-s),c*.25/e));
  q("res").textContent="الكمية: "+n+" سهم، القيمة: "+(n*e).toFixed(2)+"، الخسارة عند الوقف: "+(n*(e-s)).toFixed(2)+" (الحد الأقصى للسهم 25% من رأس المال، بدون العمولات)"};
}
var pk=document.createElement("section");$("list").parentNode.insertBefore(pk,$("list"));
function picks(){
 if(!S.length)return;
 var all=S.map(function(s,i){var a=analyze(data[i],hz),b=(BT[s[1]]||{})[hz],ok=false,acc=0;
  if(b&&b[0]){acc=Math.round(b[1]/b[0]*100);ok=b[0]>=30&&acc>Math.max(b[2],b[0]-b[2])/b[0]*100+5}
  return{s:s,a:a,b:b,acc:acc,ok:ok}}).filter(function(x){return x.a.up>=60&&(flt==="all"||x.s[2]===flt)})
  .sort(function(x,y){return(y.ok-x.ok)||(y.a.up-x.a.up)}).slice(0,5);
 pk.innerHTML="<h2>ترشيحات للمتابعة</h2>"+(all.map(function(x){
  var why=x.a.I.filter(function(r){return r[1]>.15}).map(function(r){return r[0]}).join("، "),n=(NW[x.s[1]]||[]).length;
  return"<p><b>"+esc(x.s[0])+"</b> — صعود "+x.a.up+"%<br><span class='tk'>السبب: "+(why||"مجموع المؤشرات")+
  "<br>"+(x.ok?"✅ دقته التاريخية "+x.acc+"% من "+x.b[0]+" إشارة":"⚠️ لم يثبت تفوقه في الاختبار")+" · أخبار حديثة: "+n+"</span></p>"}).join("")
  ||"<p class='tk'>لا توجد إشارات قوية حالياً.</p>")+"<p class='tk'>ترتيب آلي للمتابعة وليس توصية بالشراء. الأخبار لا تدخل في الترتيب.</p>";
}
var oldList=list;list=function(){oldList();picks()};
var old=det;det=function(){old();extra()};
function get(n){return fetch("data/"+n+".json").then(function(r){return r.ok?r.json():{}}).catch(function(){return{}})}
Promise.all([get("backtest"),get("news")]).then(function(x){BT=x[0];NW=x[1];if(S.length){list();if(opn>=0)det()}});
setInterval(check,60000);setTimeout(check,5000);
})();
