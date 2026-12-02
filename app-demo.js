const $=s=>document.querySelector(s);
const content=$('#content'), dialog=$('#dialog');
let state, filter={unit:'Semua Unit',branch:'Seluruh Apotek',month:'',date:''}, renderToken=0;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const option=(value,selected)=>'<option'+(value===selected?' selected':'')+'>'+esc(value)+'</option>';
const choices=(values,selected)=>values.map(x=>option(x,selected)).join('');
const attr=(name,value)=>name+'="'+esc(value)+'"';
const field=(label,name,value='',type='text',extra='')=>'<label>'+label+'<input '+attr('name',name)+' '+attr('type',type)+' '+attr('value',value)+' '+extra+'></label>';
const textarea=(label,name,value='')=>'<label>'+label+'<textarea '+attr('name',name)+'>'+esc(value)+'</textarea></label>';
const select=(label,name,options,selected)=>'<label>'+label+'<select '+attr('name',name)+'>'+choices(options,selected)+'</select></label>';
const check=(label,name,value,checked)=>'<label class="check"><input type="checkbox" '+attr('name',name)+' '+attr('value',value)+(checked?' checked':'')+'>'+esc(label)+'</label>';
const button=(text,id,quiet=false)=>'<button type="button" '+attr('id',id)+(quiet?' class="quiet"':'')+'>'+text+'</button>';
const link=(text,target,style='button')=>'<a '+attr('class',style)+' '+attr('href','#'+target)+'>'+text+'</a>';
const empty=text=>'<p class="muted">'+text+'</p>';
const status=(text,issue=false)=>'<span class="'+(issue?'issue':'status')+'">'+esc(text)+'</span>';
const formatDay=date=>date?new Intl.DateTimeFormat('id-ID',{dateStyle:'long',timeZone:'Asia/Makassar'}).format(new Date(date.length===10?date+'T12:00:00+08:00':date)):'';
const formatTime=at=>at?new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Makassar'}).format(new Date(at))+' WITA':'';
const number=(n,unit)=>n===null||n===undefined?'Belum ada data':unit==='Rp'?new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:2}).format(n):new Intl.NumberFormat('id-ID').format(n)+(unit?' '+unit:'');
const director=()=>state.user.division==='Direktur';
const records=kind=>state.records.filter(r=>r.kind===kind);
const divisions=()=>director()?state.divisions:[state.user.division];
const ownScopes=()=>state.scopes.filter(scope=>director()||JSON.parse(state.user.scopes).some(s=>s===scope||s===state.scopes[0]||s===state.scopes[2]&&state.branches.includes(scope)));
const editable=r=>director()||r.division===state.user.division&&ownScopes().includes(r.scope);
const myReport=()=>records('report').find(r=>r.period===state.today&&r.division===state.user.division);
const todayScheduled=()=>state.scheduled;
const scheduled=date=>new Date(date+'T12:00:00+08:00').getUTCDay()!==0;
const reportStatus=(r,date)=>!scheduled(date)?'Tidak ada jadwal':!r?.sent?'Belum masuk':r.sent>new Date(date+'T21:00:00+08:00').toISOString()?'Terlambat':'Sudah masuk';
const pending=r=>r.data.request&&!r.data.decision;
const needsFollowup=r=>r.data.decision&&!r.data.decision.done;
const scopeMatch=scope=>filter.unit==='Semua Unit'||scope==='Kedua perusahaan'||(filter.unit==='PBF MBF'?scope===filter.unit:scope==='Seluruh Apotek'||(filter.branch==='Seluruh Apotek'?state.branches.includes(scope):scope===filter.branch));
const filteredWorks=()=>records('work').filter(r=>scopeMatch(r.scope)&&(r.period.slice(0,7)===filter.month||r.data.due.slice(0,7)===filter.month||r.data.status!=='Selesai'&&r.data.due.slice(0,7)<filter.month));
const filteredMetrics=()=>records('metric').filter(r=>scopeMatch(r.scope)&&r.period===filter.month);
const target=(kind,id)=>kind+'-'+id;
function feedback(message){
  $('#feedback').textContent=message;
  clearTimeout(feedback.timer);
  feedback.timer=setTimeout(()=>$('#feedback').textContent='',4500);
}
let demoAccount;
async function api(path,data){
  if(path==='state'){
    if(!demoAccount)throw Object.assign(Error('Pilih peran demo.'),{status:401});
    return structuredClone(demoData[demoAccount]);
  }
  if(path==='logout'){
    demoAccount=undefined;
    return {};
  }
  if(path==='deliveries'&&demoAccount)return [];
  if(path.startsWith('records/')&&demoAccount){
    const record=demoData[demoAccount].records.find(item=>String(item.id)===path.split('/')[1]);
    if(record)return {record,history:[]};
  }
  throw Error('Pratinjau publik hanya untuk melihat. Perubahan tidak disimpan.');
}
async function refresh(){
  state=await api('state');
  filter.month ||= state.today.slice(0,7);
  filter.date ||= state.today;
}
const formData=form=>Object.fromEntries(new FormData(form));
function submit(form,handler){
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const error=form.querySelector('.error');
    const buttons=[...form.querySelectorAll('button')];
    buttons.forEach(b=>b.disabled=true);
    error.textContent='';
    try{await handler(formData(form),event.submitter);}
    catch(e){error.textContent=e.message==='Failed to fetch'?'Koneksi terputus. Periksa jaringan dan coba lagi.':e.message;error.focus();}
    finally{buttons.forEach(b=>b.disabled=false);}
  });
}
const error='<p class="error" role="alert" tabindex="-1"></p>';
const submitButton=text=>'<button type="submit">'+text+'</button>';
function login(){
  state=null;
  $('#layout').className='';
  $('#sidebar').hidden=true;
  content.innerHTML='<section class="signin" aria-labelledby="signin-title"><div class="login signin-form">'+
    '<span class="signin-brand">Mitra Berkah Farmasi</span><h1 id="signin-title">Pratinjau MBF Dashboard</h1>'+
    '<p>Pilih peran untuk melihat tampilan dan contoh data. Perubahan tidak disimpan.</p>'+
    '<form id="login">'+select('Peran demo','role',Object.keys(demoData),'direktur')+error+submitButton('Buka pratinjau')+
    '</form></div><div class="signin-preview signin-logo-panel"><img class="signin-logo" src="./logo-mbf.jpg" width="1254" height="1254" alt="Mitra Berkah Farmasi dan Apotek Wahdah"></div></section>';
  const form=$('#login');
  for(const option of form.elements.role.options){
    const key=option.value;
    option.value=key;
    option.textContent=demoData[key].user.division;
  }
  submit(form,async ({role})=>{
    demoAccount=role;
    state=await api('state');
    filter={unit:'Semua Unit',branch:'Seluruh Apotek',month:state.today.slice(0,7),date:state.today};
    await render();
  });
}
function pop(title,body){
  if(dialog.open)dialog.close();
  dialog.innerHTML='<div class="bar"><h2 id="dialog-title">'+title+'</h2>'+button('Tutup','close-dialog',true)+'</div>'+body;
  dialog.showModal();
  $('#close-dialog').onclick=()=>dialog.close();
}
function portrait(avatar=state.user.avatar){
  const initials=state.user.name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
  return avatar?'<img class="portrait" width="84" height="84" alt="Foto profil" '+attr('src',avatar)+'>':'<span class="portrait" aria-label="Inisial profil">'+esc(initials)+'</span>';
}
function profile(){
  pop('Ganti avatar','<div id="preview">'+portrait()+'</div><form id="avatar-form">'+field('Unggah foto','photo','','file','accept="image/jpeg,image/png,image/webp"')+'<p class="muted">JPG, PNG, atau WebP. Maksimal 5 MB.</p>'+check('Gunakan inisial','initials','yes',false)+error+'<div class="actions">'+submitButton('Simpan avatar')+button('Batal','cancel-avatar',true)+'</div></form>');
  const form=$('#avatar-form'), input=form.elements.photo, initials=form.elements.initials;
  let photo=state.user.avatar;
  let reading=false;
  input.onchange=()=>{
    const file=input.files[0];
    if(!file)return;
    initials.checked=false;
    if(file.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){
      form.querySelector('.error').textContent='Gunakan JPG, PNG, atau WebP dengan ukuran maksimal 5 MB.';
      input.value='';
      return;
    }
    const reader=new FileReader();
    reading=true;
    reader.onload=()=>{reading=false;photo=reader.result;if(dialog.open&&$('#preview'))$('#preview').innerHTML=portrait(initials.checked?null:photo);};
    reader.onerror=()=>{reading=false;form.querySelector('.error').textContent='Foto gagal dibaca. Pilih ulang foto.';};
    reader.readAsDataURL(file);
    form.querySelector('.error').textContent='';
  };
  initials.onchange=()=>$('#preview').innerHTML=portrait(initials.checked?null:photo);
  $('#cancel-avatar').onclick=()=>dialog.close();
  submit(form,async()=>{
    if(reading)throw Error('Tunggu hingga pratinjau foto tampil.');
    await api('avatar',{avatar:initials.checked?null:photo});
    dialog.close();
    await refresh();
    await render();
    feedback('Avatar disimpan.');
  });
}
function filters(withDate=false){
  return '<form class="filters" id="filters">'+select('Unit usaha','unit',['Semua Unit','PBF MBF','Apotek'],filter.unit)+(filter.unit==='Apotek'?select('Cakupan apotek','branch',['Seluruh Apotek',...state.branches],filter.branch):'')+field('Periode kinerja','month',filter.month,'month','required')+(withDate?field('Tanggal laporan','date',filter.date,'date','required'):'')+submitButton('Terapkan filter')+'</form>';
}
function bindFilters(){
  const form=$('#filters');
  if(!form)return;
  form.onsubmit=event=>{event.preventDefault();Object.assign(filter,formData(form));void render();};
  if(form.elements.unit)form.elements.unit.onchange=()=>{
    Object.assign(filter,formData(form));
    void render().then(()=>$('#filters select[name="unit"]')?.focus());
  };
}
const rowList=(items,message)=>items.length?'<ul class="rows">'+items.map(x=>'<li><div><h3>'+esc(x.title)+'</h3><p class="muted">'+esc(x.meta)+'</p></div>'+link('Buka detail',x.href,'text-link')+'</li>').join('')+'</ul>':empty(message);
function workRows(items,message){
  return rowList(items.map(w=>({title:w.data.title,meta:[w.division,w.scope,w.data.status,w.data.owner,formatDay(w.data.due)].join(' · '),href:target('work',w.id)})),message);
}
function compliance(date){
  const list=records('report').filter(r=>r.period===date);
  return '<ul class="rows">'+divisions().map(d=>{
    const r=list.find(x=>x.division===d), label=reportStatus(r,date);
    return '<li><div><strong>'+esc(d)+'</strong><p>'+status(label,['Belum masuk','Terlambat'].includes(label))+'</p></div>'+(r?.sent?link('Buka detail',target('report',r.id),'text-link'):'')+'</li>';
  }).join('')+'</ul>';
}
function dashboardCharts(work, metrics){
  const groups=Map.groupBy(work,r=>r.data.status);
  const workChart=work.length?[...groups].map(([label,items])=>
    '<details class="chart-group"><summary><span>'+esc(label)+'</span><strong>'+items.length+'</strong><progress aria-label="'+esc(label)+'" value="'+items.length+'" max="'+work.length+'"></progress></summary>'+workRows(items,'')+'</details>'
  ).join(''):empty('Belum ada pekerjaan pada filter ini.');
  const comparable=metrics.filter(r=>r.data.target>0&&Number.isFinite(r.data.value));
  const metricChart=comparable.length?comparable.map(r=>{
    const d=r.data;
    const percentage=100*d.value/d.target;
    return '<div class="chart-group">'+link(esc(d.title+' · '+r.scope),target('metric',r.id),'text-link')+
      '<p><strong>'+esc(number(percentage,'%'))+'</strong> · '+esc(number(d.value,d.unit))+' dari '+esc(number(d.target,d.unit))+'</p>'+
      '<progress aria-label="'+esc(d.title+' · '+r.scope)+'" value="'+Math.max(0,Math.min(100,percentage))+'" max="100"></progress></div>';
  }).join(''):empty('Belum ada indikator dengan target dan realisasi pada filter ini.');
  return '<section class="section"><h2>Grafik kinerja</h2><div class="columns"><div class="panel"><h3>Status pekerjaan</h3>'+workChart+'</div><div class="panel"><h3>Pencapaian target bulanan</h3>'+metricChart+'</div></div></section>';
}
function reportWeek(end, reports=records('report')){
  const dates=Array.from({length:7},(_,index)=>{
    const date=new Date(end+'T00:00:00Z');
    date.setUTCDate(date.getUTCDate()+index-6);
    return date.toISOString().slice(0,10);
  });
  const columns=dates.map(date=>{
    const dayReports=reports.filter(r=>r.period===date);
    const entries=divisions().map(division=>[division,dayReports.find(r=>r.division===division)]);
    const count=entries.filter(([,report])=>report?.sent).length;
    const label=new Intl.DateTimeFormat('id-ID',{weekday:'short',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
    const countLabel=scheduled(date)?count+'/'+entries.length:'Libur';
    const list=entries.map(([division,report])=>'<li><div><strong>'+esc(division)+'</strong><p>'+status(reportStatus(report,date),scheduled(date)&&!report?.sent)+'</p></div>'+(report?.sent?link('Buka laporan',target('report',report.id),'text-link'):'')+'</li>').join('');
    const chartBar=scheduled(date)?'<meter min="0" max="'+entries.length+'" value="'+count+'" aria-label="'+esc(label+' · '+countLabel)+'"></meter>':'<span class="day-off"></span>';
    return '<details class="report-day" name="report-week-day"><summary><strong>'+esc(countLabel)+'</strong>'+chartBar+'<span>'+esc(label)+'</span></summary><ul class="rows">'+list+'</ul></details>';
  });
  return '<section class="section panel" id="report-week"><h2>Laporan tujuh hari</h2><p class="muted">Pilih tanggal untuk melihat status dan membuka laporan.</p><div class="report-week">'+columns.join('')+'</div></section>';
}

function dashboardSummary(work, reports, date){
  const finished=work.filter(r=>r.data.status==='Selesai').length;
  const incoming=new Set(reports.filter(r=>r.period===date&&r.sent).map(r=>r.division)).size;
  const cards=[
    ['Pekerjaan aktif',work.length-finished,'work'],
    ['Pekerjaan selesai',finished,'work'],
    ['Menunggu keputusan',work.filter(pending).length,'decisions'],
    ['Laporan pada tanggal dipilih',scheduled(date)?incoming+' / '+divisions().length:'Libur','report-week'],
  ];
  return '<div class="summary-grid" aria-label="Ringkasan dashboard">'+cards.map(([label,value,destination])=>{
    const card='<span>'+esc(label)+'</span><strong>'+esc(String(value))+'</strong>';
    return destination==='report-week'?'<a class="summary-card" href="#report-week">'+card+'</a>':link(card,destination,'summary-card');
  }).join('')+'</div>';
}
function home(){
  const report=myReport(), work=filteredWorks(), today=state.today;
  const incoming=records('report').filter(r=>r.period===today&&r.sent).length;
  const decisionCount=records('work').filter(pending).length;
  const blocked=r=>r.data.status==='Terhambat'||(r.data.status!=='Selesai'&&r.data.due<today);
  const summary=director()?(todayScheduled()?incoming+' dari '+state.divisions.length+' divisi sudah mengirim laporan · ':'')+decisionCount+' keputusan menunggu · '+records('work').filter(blocked).length+' pekerjaan perlu perhatian':(todayScheduled()?reportStatus(report,today)+' · Tenggat 21.00 WITA':'Tidak ada jadwal laporan hari ini');
  const cta=director()?link('Lihat yang perlu perhatian','attention'):todayScheduled()?link(report?.sent?'Lihat laporan hari ini':report?'Lanjutkan draf':'Isi laporan hari ini','report'):link('Lihat pekerjaan saya','work');
  const identity=director()?'Direktur':'Manajer '+state.user.division;
  let html='<div class="bar"><span>'+formatDay(today)+' · WITA</span>'+(state.demo?'<span class="data-demo">Data demo</span>':'')+'</div><section class="hero">'+portrait()+'<div><h1>Selamat datang, '+esc(state.user.name)+'</h1><p class="identity">'+esc(identity)+'</p><p>'+esc(summary)+'</p><div class="actions">'+cta+'<button type="button" id="hero-avatar" class="profile-link">Ganti avatar</button></div></div></section>';
  const reportDate=director()?filter.date:today;
  const reports=records('report');
  html+=dashboardSummary(director()?work:records('work'),reports,reportDate);
  if(director()){
    const attention=work.filter(r=>blocked(r)||pending(r));
    const missing=records('report').filter(r=>r.period===filter.date&&r.sent).map(r=>r.division);
    html+='<section id="attention" tabindex="-1"><h2>Perlu perhatian</h2>'+filters(true)+workRows(attention,'Tidak ada pekerjaan yang perlu perhatian pada filter ini.')+(scheduled(filter.date)&&missing.length<state.divisions.length?'<p class="issue">Laporan belum masuk · '+esc(state.divisions.filter(d=>!missing.includes(d)).join(', '))+'</p>':'')+'</section>';
    html+=dashboardCharts(work,filteredMetrics());
    if(filter.unit==='Semua Unit'){
      const metrics=filteredMetrics().filter(r=>r.data.title==='Omzet'&&r.scope!=='Kedua perusahaan');
      html+='<section class="section"><h2>Omzet per unit</h2><div class="columns">'+['PBF MBF','Apotek'].map(unit=>'<div class="panel"><h3>'+unit+'</h3>'+metricTable(metrics.filter(r=>unit==='PBF MBF'?r.scope===unit:r.scope!== 'PBF MBF'),true)+'</div>').join('')+'</div></section>';
    }
    html+='<section class="section"><h2>Target dan realisasi bulanan</h2>'+metricTable(filteredMetrics())+'</section><section class="section"><h2>Status laporan · '+formatDay(filter.date)+'</h2>'+compliance(filter.date)+'</section><section class="section"><h2>Menunggu keputusan saya</h2>'+workRows(work.filter(pending),'Tidak ada permintaan keputusan.')+'</section>';
  }else{
    html+='<section><h2>Laporan hari ini</h2><p>'+status(reportStatus(report,today))+'</p></section><section class="section"><h2>Pekerjaan saya</h2>'+workRows(records('work').filter(r=>r.data.status!=='Selesai'),'Belum ada pekerjaan aktif.')+'</section>';
  }
  if(!director())html+=dashboardCharts(records('work'),filteredMetrics());
  html+=reportWeek(reportDate,reports);
  return html+'<section class="section"><h2>'+(director()?'Tindak lanjut keputusan':'Keputusan Direktur yang perlu ditindaklanjuti')+'</h2>'+workRows((director()?work:records('work')).filter(needsFollowup),'Tidak ada tindak lanjut terbuka.')+'</section>';
}
function metricTable(items,compact=false){
  if(!items.length)return empty('Belum ada data.');
  if(compact)return '<ul class="rows">'+items.map(r=>'<li><div><h3>'+esc(r.scope)+'</h3><p>'+esc(number(r.data.value,r.data.unit))+'</p></div>'+link('Buka detail',target('metric',r.id),'text-link')+'</li>').join('')+'</ul>';
  return '<div class="table" tabindex="0" role="region" aria-label="Tabel indikator"><table><thead><tr>'+['Indikator','Target','Realisasi','Selisih','Pembaruan'].map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+items.map(r=>{
    const d=r.data, difference=d.value===null||d.target===null?null:d.value-d.target;
    return '<tr><td>'+link(esc(d.title),target('metric',r.id),'text-link')+'<br><small>'+esc(r.division+' · '+r.scope)+'</small></td><td>'+esc(number(d.target,d.unit))+'</td><td>'+esc(number(d.value,d.unit))+'</td><td>'+esc(number(difference,d.unit))+'</td><td>'+formatTime(r.updated)+'<br><small>'+esc(d.review)+'</small></td></tr>';
  }).join('')+'</tbody></table></div>';
}
function reportForm(r){
  const types=['Progres pekerjaan','Hambatan dan risiko','Keputusan atau dukungan','Tindak lanjut'];
  const defaults=types.map((type,index)=>({type,scope:ownScopes()[0],text:index===0&&!r?records('work').filter(w=>w.updated&&new Date(w.updated).toLocaleDateString('sv-SE',{timeZone:'Asia/Makassar'})===state.today&&editable(w)).map(w=>w.data.title+' · '+w.data.status+' ('+w.data.progress+'%)').join('\n'):''}));
  const points=r?.data.points.length?r.data.points:defaults;
  content.innerHTML='<div class="bar"><h1>Laporan harian</h1></div><p>'+formatDay(r?.period||state.today)+' · Tenggat 21.00 WITA</p><p>'+status(reportStatus(r,r?.period||state.today))+(r?.sent?' · Pertama dikirim '+formatTime(r.sent):'')+'</p><form id="report-form" class="panel"><div id="points"></div>'+button('Tambah poin','add-point',true)+check('Tidak ada perubahan hari ini','unchanged','yes',r?.data.unchanged)+error+'<div class="actions"><button type="submit" name="send" value="yes">'+(r?.sent?'Kirim pembaruan':'Kirim laporan')+'</button><button class="quiet" type="submit" name="save">Simpan '+(r?.sent?'pembaruan':'draf')+'</button></div></form>';
  const add=(point={})=>$('#points').insertAdjacentHTML('beforeend','<fieldset class="section"><legend>Poin laporan</legend>'+select('Jenis poin','type',types,point.type)+select('Cakupan','scope',ownScopes(),point.scope)+textarea('Catatan','text',point.text)+'</fieldset>');
  points.forEach(add);
  $('#add-point').onclick=()=>{add();$('#points fieldset:last-child select').focus();};
  submit($('#report-form'),async(data,by)=>{
    const points=[...$('#points').querySelectorAll('fieldset')].map(f=>Object.fromEntries([...f.querySelectorAll('[name]')].map(x=>[x.name,x.value])));
    const submitted=by?.name==='send';
    const result=await api('records',{kind:'report',id:r?.id,submit:submitted,data:{points,unchanged:data.unchanged==='yes'}});
    await refresh();
    if(submitted)location.hash=target('report',result.id);else await render();
    feedback(submitted?'Laporan dikirim.':r?.sent?'Pembaruan disimpan.':'Draf disimpan.');
  });
}
function details(items){
  return '<dl>'+items.map(([key,value])=>'<dt><strong>'+key+'</strong></dt><dd>'+esc(value||'—')+'</dd>').join('')+'</dl>';
}
function workForm(r){
  const d=r?.data||{};
  const participants=state.divisions.map(x=>check(x,'participants',x,d.participants?.includes(x))).join('');
  pop(r?'Ubah pekerjaan':'Tambah pekerjaan','<form id="edit-work">'+(!r&&director()?select('Divisi pemilik','division',state.divisions):'')+field('Judul pekerjaan','title',d.title,'text','required maxlength="180"')+select('Unit atau cabang','scope',ownScopes(),r?.scope)+field('Penanggung jawab','owner',d.owner||state.user.name,'text','required')+field('Tenggat','due',d.due||state.today,'date','required')+select('Status','status',['Berjalan','Terhambat','Selesai'],d.status)+field('Progres (%)','progress',d.progress??0,'number','required min="0" max="100"')+textarea('Akar penyebab atau hambatan','cause',d.cause)+textarea('Dampak dan risiko','impact',d.impact)+textarea('Langkah berikutnya','next',d.next)+textarea('Permintaan keputusan atau dukungan','request',d.request)+field('Keputusan diperlukan pada','decisionDue',d.decisionDue,'date')+'<fieldset><legend>Libatkan divisi lain</legend>'+participants+'</fieldset>'+error+submitButton('Simpan pekerjaan')+'</form>');
  submit($('#edit-work'),async values=>{
    values.participants=new FormData($('#edit-work')).getAll('participants');
    const result=await api('records',{kind:'work',id:r?.id,division:values.division,scope:values.scope,data:values});
    await saved('work',result.id,'Pekerjaan disimpan.');
  });
}
async function saved(kind,id,message){
  dialog.close();
  await refresh();
  if(location.hash==='#'+target(kind,id))await render();else location.hash=target(kind,id);
  feedback(message);
}
function decisionForm(r,followup){
  const d=r.data.decision||{};
  pop(followup?'Perbarui tindak lanjut':'Beri keputusan','<form id="decision-form">'+(followup?textarea('Catatan tindak lanjut','note',d.followup)+check('Tindak lanjut selesai','done','yes',d.done):select('Keputusan','result',['Setujui','Tolak','Minta revisi','Beri arahan'])+textarea('Catatan keputusan','note',d.note)+field('Penanggung jawab tindak lanjut','owner',d.owner||r.data.owner,'text','required')+field('Tenggat tindak lanjut','due',d.due||r.data.due,'date','required'))+error+submitButton(followup?'Simpan tindak lanjut':'Simpan keputusan')+'</form>');
  submit($('#decision-form'),async values=>{
    if(followup) values.done=values.done==='yes';
    await api('records',{kind:'work',id:r.id,action:followup?'followup':'decision',data:values});
    await saved('work',r.id,followup?'Tindak lanjut disimpan.':'Keputusan disimpan.');
  });
}
function metricForm(r){
  const d=r?.data||{};
  const known=[...new Set(Object.values(state.catalog).flat())];
  pop(r?'Ubah indikator':'Tambah indikator','<form id="metric-form">'+(!r&&director()?select('Divisi pemilik','division',state.divisions):'')+field('Nama indikator','title',d.title,'text','required list="catalog"')+'<datalist id="catalog">'+choices(known)+'</datalist>'+select('Cakupan','scope',ownScopes(),r?.scope)+field('Periode','period',r?.period||filter.month,'month','required')+field('Satuan','unit',d.unit,'text','required')+textarea('Definisi','definition',d.definition)+field('Frekuensi pembaruan','frequency',d.frequency,'text','required')+field('Sumber resmi','source',d.source,'text','required')+field('Pemilik data','owner',d.owner||state.user.name,'text','required')+field('Realisasi','value',d.value,'number','step="any"')+(director()?field('Target atau ambang','target',d.target,'number','step="any"')+select('Status pemeriksaan','review',['Sementara','Sudah diperiksa'],d.review):'')+'<label>Pekerjaan terkait<select name="work"><option value="">Tanpa tautan</option>'+records('work').map(w=>'<option value="'+w.id+'"'+(String(w.id)===d.work?' selected':'')+'>'+esc(w.data.title)+'</option>').join('')+'</select></label>'+error+submitButton('Simpan indikator')+'</form>');
  submit($('#metric-form'),async values=>{
    for(const k of ['value','target'])values[k]=values[k]?Number(values[k]):null;
    const result=await api('records',{kind:'metric',id:r?.id,scope:values.scope,division:values.division,period:values.period,data:values});
    await saved('metric',result.id,'Indikator disimpan.');
  });
}
function trend(r){
  const related=records('metric').filter(x=>x.data.title===r.data.title&&x.data.unit===r.data.unit&&x.division===r.division&&x.scope===r.scope&&x.data.value!==null).sort((a,b)=>a.period.localeCompare(b.period)).slice(-6);
  if(!related.length)return empty('Belum ada data tren.');
  const max=Math.max(1,...related.map(x=>Math.abs(x.data.value)));
  return '<ul class="rows">'+related.map(x=>'<li><div>'+esc(x.period)+' · '+esc(number(x.data.value,x.data.unit))+'</div><meter min="'+(-max)+'" max="'+max+'" value="'+x.data.value+'" aria-label="Realisasi '+esc(x.period)+'"></meter></li>').join('')+'</ul>';
}
async function recordDetail(kind,id,token){
  content.innerHTML='<p role="status">Memuat detail…</p>';
  const result=await api('records/'+id);
  if(token!==renderToken)return;
  const r=result.record,d=r.data;
  if(kind!==r.kind)throw Error('Jenis detail tidak sesuai.');
  const back=link('Kembali',kind,'quiet button');
  if(kind==='work'){
    content.innerHTML='<div class="bar"><h1>'+esc(d.title)+'</h1>'+back+'</div><p>'+status(d.status,d.status==='Terhambat')+' · '+esc(r.scope+' · '+r.division)+'</p><div class="panel">'+details([['Penanggung jawab',d.owner],['Tenggat',formatDay(d.due)],['Progres',d.progress+'%'],['Hambatan atau akar penyebab',d.cause],['Dampak dan risiko',d.impact],['Langkah berikutnya',d.next],['Divisi yang dilibatkan',d.participants.join(', ')],['Permintaan keputusan',d.request],['Keputusan diperlukan',formatDay(d.decisionDue)]])+'</div><div class="actions section">'+(editable(r)?button('Ubah pekerjaan','edit-work'): '')+(director()?button('Beri keputusan','decision',editable(r)): '')+'</div>'+(d.decision?'<section class="section"><h2>Keputusan dan tindak lanjut</h2>'+details([['Keputusan',d.decision.result],['Catatan',d.decision.note],['Waktu keputusan',formatTime(d.decision.at)],['Penanggung jawab',d.decision.owner],['Tenggat',formatDay(d.decision.due)],['Status',d.decision.done?'Selesai':'Perlu ditindaklanjuti'],['Tindak lanjut',d.decision.followup]])+button('Perbarui tindak lanjut','followup')+'</section>':'');
    if($('#edit-work'))$('#edit-work').onclick=()=>workForm(r);
    if($('#decision'))$('#decision').onclick=()=>decisionForm(r,false);
    if($('#followup'))$('#followup').onclick=()=>decisionForm(r,true);
  }else if(kind==='metric'){
    content.innerHTML='<div class="bar"><h1>'+esc(d.title)+'</h1>'+back+'</div><p>'+esc(r.scope+' · '+r.division+' · '+r.period)+'</p><div class="panel">'+details([['Target atau ambang',number(d.target,d.unit)],['Realisasi',number(d.value,d.unit)],['Definisi',d.definition],['Frekuensi',d.frequency],['Sumber resmi',d.source],['Pemilik data',d.owner],['Pemeriksaan',d.review],['Pembaruan',formatTime(r.updated)]])+(d.work&&records('work').some(x=>String(x.id)===d.work)?link('Buka pekerjaan terkait',target('work',d.work)):'')+'</div><section class="section"><h2>Tren realisasi</h2>'+trend(r)+'</section>'+(editable(r)?button('Ubah indikator','edit-metric'):'');
    if($('#edit-metric'))$('#edit-metric').onclick=()=>metricForm(r);
  }else{
    content.innerHTML='<div class="bar"><h1>Laporan '+esc(r.division)+'</h1>'+back+'</div><p>'+formatDay(r.period)+' · '+status(reportStatus(r,r.period))+'</p><p>'+esc(r.sent?'Pertama dikirim '+formatTime(r.sent):'Masih berupa draf.')+'</p><div class="panel">'+(d.unchanged?'<p>Tidak ada perubahan hari ini.</p>':'')+d.points.map(p=>'<h3>'+esc(p.type)+'</h3><p class="muted">'+esc(p.scope)+'</p>'+details([['Catatan',p.text]])).join('')+'</div>'+(!director()?'<div class="section">'+link('Perbarui laporan','edit-report-'+r.id)+'</div>':'');
  }
  content.insertAdjacentHTML('beforeend','<section class="section"><h2>Riwayat pembaruan</h2>'+(result.history.length?result.history.map(h=>'<details><summary>'+formatTime(h.at)+' · '+esc(h.name)+'</summary>'+historyDetails(kind,h.data)+'</details>').join(''):empty('Belum ada perubahan tercatat.'))+'</section>');
}
function historyDetails(kind,d){
  if(kind==='report')return details([['Tanpa perubahan',d.unchanged?'Ya':'Tidak'],...d.points.map(p=>[esc(p.type),p.scope+' · '+p.text])]);
  if(kind==='metric')return details([['Target',number(d.target,d.unit)],['Realisasi',number(d.value,d.unit)],['Pemeriksaan',d.review]]);
  return details([['Status',d.status],['Progres',d.progress+'%'],['Langkah berikutnya',d.next],['Permintaan',d.request],['Keputusan',d.decision?.result],['Catatan keputusan',d.decision?.note],['Tindak lanjut',d.decision?.followup]]);
}
function accountForm(u){
  pop(u?'Ubah akun':'Tambah akun','<form id="account-form">'+field('Nama','name',u?.name,'text','required')+field('Email','email',u?.email,'email','required')+select('Divisi atau peran','division',[...state.divisions,'Direktur'],u?.division)+field(u?'Kata sandi baru (opsional)':'Kata sandi awal','password','','password','autocomplete="new-password" minlength="12" '+(u?'':'required'))+'<fieldset><legend>Cakupan unit bagi Manajer</legend>'+state.scopes.map(x=>check(x,'scopes',x,u&&JSON.parse(u.scopes).includes(x))).join('')+'</fieldset>'+error+submitButton('Simpan akun')+'</form>');
  submit($('#account-form'),async values=>{
    values.scopes=new FormData($('#account-form')).getAll('scopes');
    await api('accounts',{...values,id:u?.id});
    dialog.close();
    await refresh();
    await render();
    feedback('Akun disimpan.');
  });
}
async function render(){
  if(!state)return login();
  const token=++renderToken;
  const page=location.hash.slice(1)||'home';
  const menu=[['home','Beranda'],['work','Pekerjaan'],['report','Laporan Harian'],['metric','Kinerja'],['decisions','Keputusan'],['profile','Profil Saya'],...(director()?[['accounts','Akun'],['deliveries','Pengingat']]:[])];
  $('#layout').className='signed';
  $('#sidebar').hidden=false;
  $('#navigation').innerHTML=menu.map(([id,label])=>'<a href="#'+id+'"'+(page===id||page.startsWith(id+'-')||id==='home'&&(page==='attention'||page==='report-week')?' aria-current="page"':'')+'>'+label+'</a>').join('');
  try{
    const detail=page.match(/^(work|metric|report)-(\d+)$/);
    if(detail)return await recordDetail(detail[1],detail[2],token);
    if(page==='home'||page==='attention'||page==='report-week'||page==='content'){
      content.innerHTML=home();
      $('#hero-avatar').onclick=profile;
      bindFilters();
      if(page==='attention'&&$('#attention')){$('#attention').focus();$('#attention').scrollIntoView();}
    }else if(page==='work'){
      content.innerHTML='<div class="bar"><h1>Pekerjaan</h1>'+button('Tambah pekerjaan','add-work')+'</div>'+filters()+workRows(filteredWorks(),'Belum ada pekerjaan pada filter ini.');
      bindFilters();
      $('#add-work').onclick=()=>workForm();
    }else if(page==='metric'){
      content.innerHTML='<div class="bar"><h1>Kinerja</h1>'+button('Tambah indikator','add-metric')+'</div>'+filters()+metricTable(filteredMetrics())+'<section class="section"><h2>Daftar indikator</h2>'+Object.entries(state.catalog).filter(([d])=>director()||d===state.user.division).map(([d,names])=>'<details><summary>'+esc(d)+'</summary><ul>'+names.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul></details>').join('')+'</section>';
      bindFilters();
      $('#add-metric').onclick=()=>metricForm();
    }else if(page==='report'&&director()){
      content.innerHTML='<h1>Laporan harian</h1><form id="filters" class="filters">'+field('Tanggal laporan','date',filter.date,'date','required')+submitButton('Lihat laporan')+'</form>'+compliance(filter.date);
      bindFilters();
    }else if(!director()&&(page==='report'||/^edit-report-\d+$/.test(page))){
      const edit=page.startsWith('edit-report-'), r=edit?records('report').find(x=>x.id===Number(page.split('-').at(-1))):myReport();
      if(edit&&!r)throw Error('Laporan tidak ditemukan.');
      if(!edit&&!todayScheduled()){content.innerHTML='<h1>Laporan harian</h1>'+empty('Tidak ada jadwal laporan hari ini.')+link('Lihat pekerjaan saya','work');}
      else if(!edit&&r?.sent){location.hash=target('report',r.id);}
      else reportForm(r);
      if(!edit&&(!r?.sent||!todayScheduled())){
        content.insertAdjacentHTML('beforeend','<section class="section"><h2>Riwayat laporan</h2>'+rowList(records('report').filter(x=>x.period!==state.today).map(x=>({title:formatDay(x.period),meta:reportStatus(x,x.period),href:target('report',x.id)})),'Belum ada laporan sebelumnya.')+'</section>');
      }
    }else if(page==='decisions'){
      const work=records('work');
      content.innerHTML='<h1>Keputusan</h1><section class="section"><h2>Menunggu keputusan</h2>'+workRows(work.filter(pending),'Tidak ada permintaan yang menunggu.')+'</section><section class="section"><h2>Tindak lanjut</h2>'+workRows(work.filter(needsFollowup),'Tidak ada tindak lanjut terbuka.')+'</section><section class="section"><h2>Riwayat selesai</h2>'+workRows(work.filter(r=>r.data.decision?.done),'Belum ada tindak lanjut selesai.')+'</section>';
    }else if(page==='profile'){
      content.innerHTML='<h1>Profil saya</h1><div class="panel">'+portrait()+details([['Nama',state.user.name],['Email',state.user.email],['Divisi',state.user.division]])+button('Ganti avatar','profile-avatar')+'</div>';
      $('#profile-avatar').onclick=profile;
    }else if(page==='accounts'&&director()){
      content.innerHTML='<div class="bar"><h1>Akun</h1>'+button('Tambah akun','add-account')+'</div><ul class="rows">'+state.users.map(u=>'<li><div><h3>'+esc(u.name)+'</h3><p>'+esc(u.division+' · '+u.email)+'</p><p class="muted">'+esc(JSON.parse(u.scopes).join(', '))+'</p></div><button type="button" class="quiet edit-account" data-id="'+u.id+'">Ubah akun</button></li>').join('')+'</ul>';
      $('#add-account').onclick=()=>accountForm();
      content.querySelectorAll('.edit-account').forEach(b=>b.onclick=()=>accountForm(state.users.find(u=>u.id===Number(b.dataset.id))));
    }else if(page==='deliveries'&&director()){
      content.innerHTML='<h1>Pengingat</h1><p>Email dan Telegram · Senin–Sabtu · 20.00 dan 21.00 WITA</p><p role="status">Memuat riwayat pengiriman…</p>';
      const deliveries=await api('deliveries');
      if(token!==renderToken)return;
      const labels={sent:'Terkirim',simulated:'Simulasi',failed:'Gagal',pending:'Menunggu',sending:'Sedang diproses',uncertain:'Perlu diperiksa'};
      content.innerHTML='<h1>Pengingat</h1><p>Email dan Telegram · Senin–Sabtu · 20.00 dan 21.00 WITA</p>'+(deliveries.length?'<ul class="rows">'+deliveries.map(r=>'<li><div><h3>'+esc(r.channel+' · '+r.recipient)+'</h3><p>'+esc(r.slot)+'</p>'+(r.error?'<p class="issue">'+esc(r.error)+'</p>':'')+'</div>'+status(labels[r.status]||r.status,r.status==='failed')+'</li>').join('')+'</ul>':empty('Belum ada riwayat pengiriman.'));
    }else throw Error('Halaman tidak ditemukan atau di luar akses Anda.');
  }catch(e){
    if(token!==renderToken)return;
    if(e.status===401)return login();
    content.innerHTML='<h1>Halaman belum dapat dibuka</h1><p class="error" role="alert">'+esc(e.message)+'</p>'+link('Kembali ke beranda','home');
  }
}
$('#logout').onclick=async()=>{
  try{await api('logout',{});history.replaceState(null,'',location.pathname);login();}catch(e){feedback(e.message);}
};
window.addEventListener('hashchange',()=>{void render();if(location.hash!=='#attention')content.focus();});
refresh().then(render).catch(e=>{
  if(e.status===401)return login();
  content.innerHTML='<h1>Dashboard gagal dimuat</h1><p role="alert">Periksa koneksi, lalu muat ulang halaman.</p><a class="button" href="./">Muat ulang</a>';
});

