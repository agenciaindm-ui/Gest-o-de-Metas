import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createClient } from '@supabase/supabase-js'
import { BarChart3, Bell, CalendarDays, ChevronDown, CircleDollarSign, ClipboardList, Crown, LogOut, Menu, Plus, RefreshCw, Settings, ShieldCheck, Target, Trophy, Users, Wallet, X } from 'lucide-react'
import './style.css'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null
const money = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const exactMoney = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const monthKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`
const dateKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
const dateLabel = d => new Intl.DateTimeFormat('pt-BR', { day:'2-digit', month:'long', year:'numeric' }).format(d)

function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('painel')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [profiles, setProfiles] = useState([])
  const [sales, setSales] = useState([])
  const [targets, setTargets] = useState([])
  const [ranking, setRanking] = useState([])
  const [settings, setSettings] = useState({ monthly_goal:240000, selling_days:26 })
  const [saleForm, setSaleForm] = useState({ amount:'', quantity:'1', note:'' })
  const [targetDraft, setTargetDraft] = useState({})
  const [settingsDraft, setSettingsDraft] = useState({ monthly_goal:'240000', selling_days:'26' })
  const [authMode, setAuthMode] = useState('login')
  const [auth, setAuth] = useState({ email:'', password:'', name:'' })
  const [showSale, setShowSale] = useState(false)
  const [selectedMonth, setSelectedMonth] = useState(monthKey(new Date()))
  const [mobileNav, setMobileNav] = useState(false)
  const isManager = profile?.role === 'manager'
  const today = dateKey(new Date())

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); if (!data.session) setLoading(false) })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); if (!next) { setProfile(null); setLoading(false) } })
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => { if (session?.user) loadProfile() }, [session])

  async function loadProfile() {
    setLoading(true)
    const { data, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).single()
    if (error) setNotice('Não foi possível carregar seu perfil. Confira se o SQL de instalação foi executado.')
    setProfile(data || null)
    setLoading(false)
  }

  useEffect(() => { if (profile) loadData() }, [profile, selectedMonth])

  async function loadData() {
    setBusy(true)
    const [p, s, t, st, r] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, role').order('full_name'),
      supabase.from('sales').select('id, seller_id, amount, quantity, note, sold_at').gte('sold_at', selectedMonth).lt('sold_at', nextMonth(selectedMonth)).order('sold_at', { ascending:false }),
      supabase.from('monthly_targets').select('seller_id, month, target_amount').eq('month', selectedMonth),
      supabase.from('store_settings').select('monthly_goal, selling_days').eq('id', 1).single(),
      supabase.rpc('get_daily_ranking', { target_day: today })
    ])
    if (p.data) setProfiles(p.data)
    if (s.data) setSales(s.data)
    if (t.data) setTargets(t.data)
    if (st.data) { setSettings(st.data); setSettingsDraft({ monthly_goal:String(st.data.monthly_goal), selling_days:String(st.data.selling_days) }) }
    if (r.data) setRanking(r.data)
    setBusy(false)
  }
  function nextMonth(value) { const d = new Date(`${value}T00:00:00`); d.setMonth(d.getMonth()+1); return monthKey(d) }

  const team = useMemo(() => profiles.filter(p => p.role !== 'manager'), [profiles])
  const visibleSales = useMemo(() => isManager ? sales : sales.filter(s => s.seller_id === profile?.id), [sales, isManager, profile])
  const monthlySales = visibleSales.reduce((sum, s) => sum + Number(s.amount), 0)
  const monthlyGoal = isManager ? Number(settings.monthly_goal) : Number(targets.find(t => t.seller_id === profile?.id)?.target_amount || 0)
  const totalStoreSales = sales.reduce((sum, s) => sum + Number(s.amount), 0)
  const storeGoal = Number(settings.monthly_goal || 240000)
  const storeRemaining = Math.max(0, storeGoal - totalStoreSales)
  const storePct = storeGoal ? totalStoreSales / storeGoal * 100 : 0
  const remainingDays = Number(settings.selling_days || 26)
  const daysElapsed = selectedMonth === monthKey(new Date()) ? Math.min(remainingDays, new Date().getDate()) : remainingDays
  const expectedPct = remainingDays > 0 ? daysElapsed / remainingDays * 100 : 0
  const sellerStats = team.map(person => {
    const own = sales.filter(s => s.seller_id === person.id)
    const sold = own.reduce((sum, s) => sum + Number(s.amount), 0)
    const count = own.reduce((sum, s) => sum + Number(s.quantity || 0), 0)
    const goal = Number(targets.find(t => t.seller_id === person.id)?.target_amount || 0)
    return { ...person, sold, count, goal, pct: goal ? sold / goal * 100 : 0, remaining:Math.max(0,goal-sold), ticket:count?sold/count:0 }
  })
  const myToday = sales.filter(s => s.seller_id === profile?.id && String(s.sold_at).slice(0,10) === today).reduce((sum,s)=>sum+Number(s.amount),0)
  const todayTeamTotal = ranking.reduce((sum,r)=>sum+Number(r.total_sales||0),0)

  async function signIn(e) { e.preventDefault(); setBusy(true); setNotice(''); const { error } = await supabase.auth.signInWithPassword({ email:auth.email, password:auth.password }); setBusy(false); if (error) setNotice(error.message) }
  async function signUp(e) { e.preventDefault(); setBusy(true); setNotice(''); const { error } = await supabase.auth.signUp({ email:auth.email, password:auth.password, options:{ data:{ full_name:auth.name } } }); setBusy(false); if (error) setNotice(error.message); else setNotice('Cadastro iniciado. Confirme seu e-mail se essa opção estiver habilitada no Supabase. O acesso inicial é de vendedor.') }
  async function signOut() { await supabase.auth.signOut() }
  async function addSale(e) {
    e.preventDefault(); const amount=Number(saleForm.amount), quantity=Number(saleForm.quantity)
    if (!(amount>0) || !(quantity>0)) { setNotice('Informe um valor e uma quantidade válidos.'); return }
    setBusy(true); const { error } = await supabase.from('sales').insert({ seller_id:profile.id, amount, quantity, note:saleForm.note.trim() || null })
    setBusy(false); if (error) setNotice(error.message); else { setNotice('Venda registrada.'); setSaleForm({amount:'',quantity:'1',note:''}); setShowSale(false); loadData() }
  }
  async function saveTargets(e) {
    e.preventDefault(); setBusy(true)
    const rows = Object.entries(targetDraft).filter(([,v])=>v!=='' && Number(v)>=0).map(([seller_id,v])=>({seller_id, month:selectedMonth, target_amount:Number(v)}))
    const { error } = await supabase.from('monthly_targets').upsert(rows, { onConflict:'seller_id,month' })
    setBusy(false); if (error) setNotice(error.message); else { setNotice('Metas atualizadas.'); loadData() }
  }
  async function saveSettings(e) {
    e.preventDefault(); setBusy(true)
    const { error } = await supabase.from('store_settings').update({ monthly_goal:Number(settingsDraft.monthly_goal), selling_days:Number(settingsDraft.selling_days) }).eq('id',1)
    setBusy(false); if (error) setNotice(error.message); else { setNotice('Configurações salvas.'); loadData() }
  }

  if (!supabase) return <SetupScreen />
  if (loading) return <div className="center-screen"><div className="spinner"/><p>Carregando Gestão de Vendas...</p></div>
  if (!session) return <AuthScreen auth={auth} setAuth={setAuth} authMode={authMode} setAuthMode={setAuthMode} signIn={signIn} signUp={signUp} busy={busy} notice={notice}/>
  if (!profile) return <div className="center-screen"><ShieldCheck size={34}/><h2>Perfil não encontrado</h2><p>Execute o SQL de instalação e entre novamente.</p><button onClick={signOut} className="btn secondary">Sair</button></div>

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?'open':''}`}>
      <div className="brand"><div className="brand-mark"><BarChart3/></div><div><strong>Gestão de Vendas</strong><small>Painel comercial</small></div><button className="icon-btn mobile-close" onClick={()=>setMobileNav(false)}><X/></button></div>
      <div className="nav-label">MENU PRINCIPAL</div>
      <nav>
        <NavButton icon={<BarChart3/>} label="Visão geral" active={tab==='painel'} onClick={()=>{setTab('painel');setMobileNav(false)}}/>
        <NavButton icon={<Trophy/>} label="Ranking diário" active={tab==='ranking'} onClick={()=>{setTab('ranking');setMobileNav(false)}}/>
        <NavButton icon={<ClipboardList/>} label="Minhas vendas" active={tab==='vendas'} onClick={()=>{setTab('vendas');setMobileNav(false)}}/>
        {isManager && <><div className="nav-label separated">GESTÃO</div><NavButton icon={<Users/>} label="Equipe e metas" active={tab==='equipe'} onClick={()=>{setTab('equipe');setMobileNav(false)}}/><NavButton icon={<Settings/>} label="Configurações" active={tab==='config'} onClick={()=>{setTab('config');setMobileNav(false)}}/></>}
      </nav>
      <div className="sidebar-bottom"><div className="user-mini"><div className="avatar">{(profile.full_name||profile.email||'U').slice(0,1).toUpperCase()}</div><div className="user-info"><strong>{profile.full_name||profile.email}</strong><small>{isManager?'Gerente':'Vendedor'}</small></div></div><button className="logout-btn" onClick={signOut}><LogOut size={17}/> Sair da conta</button></div>
    </aside>
    {mobileNav && <div className="scrim" onClick={()=>setMobileNav(false)}/>}
    <main className="main-content">
      <header className="topbar"><div className="top-left"><button className="icon-btn mobile-menu" onClick={()=>setMobileNav(true)}><Menu/></button><div><div className="eyebrow">{isManager?'ÁREA DO GERENTE':'ÁREA DO VENDEDOR'}</div><h1>{tab==='painel'?'Visão geral':tab==='ranking'?'Ranking diário':tab==='vendas'?'Minhas vendas':tab==='equipe'?'Equipe e metas':'Configurações'}</h1></div></div><div className="top-actions"><span className="today-label"><CalendarDays size={16}/>{dateLabel(new Date())}</span><button className="icon-btn" onClick={loadData} title="Atualizar"><RefreshCw size={18}/></button><div className="avatar top-avatar">{(profile.full_name||'U').slice(0,1).toUpperCase()}</div></div></header>
      {notice && <div className="notice"><span>{notice}</span><button onClick={()=>setNotice('')}><X size={16}/></button></div>}
      {tab==='painel' && <>
        <div className="welcome-row"><div><h2>Olá, {profile.full_name?.split(' ')[0]||'bem-vindo'} 👋</h2><p>{isManager?'Acompanhe os resultados e conduza sua equipe à meta.':'Confira seu desempenho e acompanhe sua evolução.'}</p></div><button className="btn primary" onClick={()=>setShowSale(true)}><Plus size={18}/> Registrar venda</button></div>
        {isManager ? <><section className="metric-grid"><Metric icon={<Target/>} label="Meta mensal da loja" value={money(storeGoal)} tone="green"/><Metric icon={<Wallet/>} label="Vendido no mês" value={money(totalStoreSales)} tone="blue"/><Metric icon={<CircleDollarSign/>} label="Falta para a meta" value={money(storeRemaining)} tone="orange"/><Metric icon={<BarChart3/>} label="Meta atingida" value={`${storePct.toFixed(1).replace('.',',')}%`} tone="purple"/></section><section className="panel progress-panel"><div className="panel-heading"><div><h3>Progresso da loja</h3><p>Desempenho acumulado no mês selecionado</p></div><span className="progress-number">{storePct.toFixed(1)}%</span></div><div className="progress-track"><div className="progress-fill" style={{width:`${Math.min(100,storePct)}%`}}/></div><div className="progress-foot"><span>{money(totalStoreSales)} realizado</span><span>{money(storeGoal)} de meta</span></div></section><section className="section-block"><div className="section-heading"><div><h3>Desempenho da equipe</h3><p>Metas, vendas e indicadores individuais</p></div><button className="text-btn" onClick={()=>setTab('equipe')}>Ver equipe <ChevronDown size={15}/></button></div><div className="seller-grid">{sellerStats.map((s,i)=><SellerCard key={s.id} person={s} index={i} expected={expectedPct}/>)}</div></section></> : <><section className="metric-grid"><Metric icon={<Target/>} label="Minha meta mensal" value={money(monthlyGoal)} tone="green"/><Metric icon={<Wallet/>} label="Meu realizado" value={money(monthlySales)} tone="blue"/><Metric icon={<CircleDollarSign/>} label="Falta vender" value={money(Math.max(0,monthlyGoal-monthlySales))} tone="orange"/><Metric icon={<BarChart3/>} label="Meta atingida" value={`${(monthlyGoal?monthlySales/monthlyGoal*100:0).toFixed(1)}%`} tone="purple"/></section><section className="panel progress-panel"><div className="panel-heading"><div><h3>Minha evolução</h3><p>Seu resultado no mês</p></div><span className="progress-number">{(monthlyGoal?monthlySales/monthlyGoal*100:0).toFixed(1)}%</span></div><div className="progress-track"><div className="progress-fill" style={{width:`${Math.min(100,monthlyGoal?monthlySales/monthlyGoal*100:0)}%`}}/></div></section><section className="metric-grid two"><Metric icon={<Trophy/>} label="Minha venda hoje" value={money(myToday)} tone="green"/><Metric icon={<Wallet/>} label="Ticket médio do mês" value={money(visibleSales.reduce((a,s)=>a+Number(s.amount),0)/Math.max(1,visibleSales.reduce((a,s)=>a+Number(s.quantity||0),0)))} tone="blue"/></section></>}
      </>}
      {tab==='ranking' && <section className="panel"><div className="panel-heading"><div><h3>Ranking de hoje</h3><p>Classificação pelo total vendido no dia · {dateLabel(new Date())}</p></div><span className="live-dot">Atualizado</span></div>{ranking.length===0?<Empty text="Ainda não há vendas registradas hoje."/>:<div className="ranking-list">{ranking.map((r,i)=><div className="ranking-row" key={r.seller_id}><div className={`rank-number rank-${i+1}`}>{i===0?<Crown size={19}/>:i+1}</div><div className="rank-person"><strong>{r.seller_name}</strong><small>{Number(r.sales_count||0)} venda(s) registradas</small></div><strong className="rank-value">{money(r.total_sales)}</strong></div>)}</div>}</section>}
      {tab==='vendas' && <section className="panel"><div className="panel-heading"><div><h3>{isManager?'Vendas registradas':'Minhas vendas'}</h3><p>Histórico do mês selecionado</p></div><button className="btn primary small" onClick={()=>setShowSale(true)}><Plus size={16}/> Nova venda</button></div><MonthPicker value={selectedMonth} onChange={setSelectedMonth}/><SalesTable sales={visibleSales} people={profiles}/></section>}
      {tab==='equipe' && isManager && <><section className="panel"><div className="panel-heading"><div><h3>Metas individuais</h3><p>Defina a meta de cada vendedor para o mês</p></div></div><MonthPicker value={selectedMonth} onChange={setSelectedMonth}/><form onSubmit={saveTargets}><div className="target-list">{team.map(p=><label className="target-row" key={p.id}><span><strong>{p.full_name||p.email}</strong><small>{p.email}</small></span><div className="currency-input"><span>R$</span><input type="number" min="0" step="0.01" placeholder={String(targets.find(t=>t.seller_id===p.id)?.target_amount||0)} value={targetDraft[p.id]??''} onChange={e=>setTargetDraft(v=>({...v,[p.id]:e.target.value}))}/></div></label>)}</div><div className="form-footer"><span>As metas são individuais e podem ser alteradas a cada mês.</span><button className="btn primary" disabled={busy||!team.length}>Salvar metas</button></div></form></section><section className="panel"><div className="panel-heading"><div><h3>Resumo da equipe</h3><p>Resultado consolidado por vendedor</p></div></div><div className="table-wrap"><table><thead><tr><th>Vendedor</th><th>Meta</th><th>Realizado</th><th>Atingido</th><th>Ticket médio</th></tr></thead><tbody>{sellerStats.map(s=><tr key={s.id}><td><strong>{s.full_name||s.email}</strong></td><td>{money(s.goal)}</td><td>{money(s.sold)}</td><td><Status pct={s.pct} expected={expectedPct}/></td><td>{money(s.ticket)}</td></tr>)}</tbody></table></div></section></>}
      {tab==='config' && isManager && <section className="panel settings-panel"><div className="panel-heading"><div><h3>Configurações da loja</h3><p>Parâmetros gerais para cálculo das metas</p></div></div><form onSubmit={saveSettings} className="settings-form"><label>Meta mensal da loja (R$)<input type="number" min="1" value={settingsDraft.monthly_goal} onChange={e=>setSettingsDraft(v=>({...v,monthly_goal:e.target.value}))}/></label><label>Dias de venda no mês<input type="number" min="1" max="31" value={settingsDraft.selling_days} onChange={e=>setSettingsDraft(v=>({...v,selling_days:e.target.value}))}/></label><button className="btn primary" disabled={busy}>Salvar configurações</button></form><div className="security-note"><ShieldCheck/><div><strong>Controle de acesso</strong><p>Novos cadastros entram como vendedores. Para conceder acesso de gerente, altere o perfil no painel SQL do Supabase seguindo as instruções do README.</p></div></div></section>}
    </main>
    {showSale && <div className="modal-backdrop" onClick={()=>setShowSale(false)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><h3>Registrar venda</h3><p>Informe os dados da venda realizada.</p></div><button className="icon-btn" onClick={()=>setShowSale(false)}><X/></button></div><form onSubmit={addSale} className="sale-form"><label>Valor da venda (R$)<input autoFocus type="number" min="0.01" step="0.01" placeholder="Ex.: 450,00" value={saleForm.amount} onChange={e=>setSaleForm(v=>({...v,amount:e.target.value}))} required/></label><label>Quantidade de itens vendidos<input type="number" min="1" step="1" value={saleForm.quantity} onChange={e=>setSaleForm(v=>({...v,quantity:e.target.value}))} required/></label><label>Observação (opcional)<input placeholder="Ex.: venda de balcão" value={saleForm.note} onChange={e=>setSaleForm(v=>({...v,note:e.target.value}))}/></label><button className="btn primary full" disabled={busy}>{busy?'Salvando...':'Salvar venda'}</button></form></div></div>}
    <footer className="app-footer">Gestão de Vendas · Controle comercial da sua equipe</footer>
  </div>
}

function AuthScreen({auth,setAuth,authMode,setAuthMode,signIn,signUp,busy,notice}) { return <div className="auth-page"><div className="auth-card"><div className="auth-brand"><div className="brand-mark"><BarChart3/></div><h1>Gestão de Vendas</h1><p>Metas claras. Equipe alinhada. Resultados acompanhados.</p></div><div className="auth-tabs"><button className={authMode==='login'?'selected':''} onClick={()=>setAuthMode('login')}>Entrar</button><button className={authMode==='signup'?'selected':''} onClick={()=>setAuthMode('signup')}>Criar conta</button></div><form onSubmit={authMode==='login'?signIn:signUp} className="auth-form">{authMode==='signup'&&<label>Nome completo<input required value={auth.name} onChange={e=>setAuth(v=>({...v,name:e.target.value}))} placeholder="Seu nome"/></label>}<label>E-mail<input type="email" required autoComplete="email" value={auth.email} onChange={e=>setAuth(v=>({...v,email:e.target.value}))} placeholder="voce@empresa.com"/></label><label>Senha<input type="password" required minLength="6" autoComplete={authMode==='login'?'current-password':'new-password'} value={auth.password} onChange={e=>setAuth(v=>({...v,password:e.target.value}))} placeholder="Mínimo de 6 caracteres"/></label>{notice&&<div className="notice">{notice}</div>}<button className="btn primary full" disabled={busy}>{busy?'Aguarde...':authMode==='login'?'Entrar no painel':'Criar minha conta'}</button></form><div className="auth-foot"><ShieldCheck size={15}/> Acesso protegido por autenticação</div></div></div> }
function SetupScreen(){return <div className="center-screen setup"><div className="brand-mark"><BarChart3/></div><h1>Gestão de Vendas</h1><h2>Configure a conexão com o banco de dados</h2><p>Crie um projeto no Supabase, execute o arquivo <code>supabase/schema.sql</code> e preencha as variáveis de ambiente no arquivo <code>.env</code>. Consulte o README incluído no projeto.</p></div>}
function NavButton({icon,label,active,onClick}){return <button className={`nav-button ${active?'active':''}`} onClick={onClick}>{icon}<span>{label}</span></button>}
function Metric({icon,label,value,tone}){return <div className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><div><span>{label}</span><strong>{value}</strong></div></div>}
function SellerCard({person,index,expected}){return <div className="seller-card"><div className="seller-card-top"><div className="seller-avatar">{(person.full_name||person.email||'?').slice(0,1).toUpperCase()}</div><div className="seller-name"><strong>{person.full_name||person.email}</strong><small>Vendedor {index+1}</small></div><Status pct={person.pct} expected={expected}/></div><div className="seller-numbers"><div><small>Realizado</small><strong>{money(person.sold)}</strong></div><div><small>Meta</small><strong>{money(person.goal)}</strong></div></div><div className="progress-track slim"><div className="progress-fill" style={{width:`${Math.min(100,person.pct)}%`}}/></div><div className="seller-bottom"><span>{person.pct.toFixed(1)}% atingido</span><span>Falta {money(person.remaining)}</span></div><div className="seller-ticket">Ticket médio <strong>{money(person.ticket)}</strong></div></div>}
function Status({pct,expected=0}){const tone=pct>=expected?'green':pct>=expected-5?'orange':'red';const label=pct>=expected?'No ritmo':pct>=expected-5?'Atenção':'Desvio';return <span className={`status ${tone}`} title={`${pct.toFixed(1)}% realizado · ${expected.toFixed(1)}% esperado`}>{label} · {pct.toFixed(1).replace('.',',')}%</span>}
function MonthPicker({value,onChange}){return <div className="month-picker"><CalendarDays size={16}/><input type="month" value={value.slice(0,7)} onChange={e=>onChange(`${e.target.value}-01`)}/></div>}
function SalesTable({sales,people}){const name=id=>people.find(p=>p.id===id)?.full_name||'Vendedor';if(!sales.length)return <Empty text="Nenhuma venda registrada neste período."/>;return <div className="table-wrap"><table><thead><tr><th>Data</th><th>Vendedor</th><th>Valor</th><th>Itens</th><th>Observação</th></tr></thead><tbody>{sales.map(s=><tr key={s.id}><td>{new Date(s.sold_at).toLocaleDateString('pt-BR')}</td><td>{name(s.seller_id)}</td><td><strong>{exactMoney(s.amount)}</strong></td><td>{s.quantity}</td><td>{s.note||'—'}</td></tr>)}</tbody></table></div>}
function Empty({text}){return <div className="empty-state"><ClipboardList size={30}/><p>{text}</p></div>}

createRoot(document.getElementById('root')).render(<App/>)
