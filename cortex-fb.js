// Córtex · Firebase (Auth + Firestore). Somente leitura nas coleções da Secretina.
// Escreve apenas em users/{uid}/cortex/* e users/{uid}/cortex_*.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, collection, getDocs, addDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { eixoConfig } from "./eixo-config.js";

// Estrutura inicial (sem dado pessoal). Gravada uma única vez se o documento não existir.
const DEFAULT_CONFIG = { versao: 4, areas: [
  { id:'fin', name:'Financeiro', color:'#B6FF3B', x:305, y:240, subs:[
    {id:'fluxo',name:'Fluxo de caixa'},{id:'contas',name:'Contas a pagar'},{id:'invest',name:'Investimentos'},{id:'patri',name:'Patrimônio'},{id:'empresas',name:'Empresas'}]},
  { id:'est', name:'Estudos', color:'#3FC8FF', x:695, y:240, subs:[
    {id:'cursos',name:'Cursos'},{id:'leituras',name:'Leituras'},{id:'cert',name:'Certificações'},{id:'idiomas',name:'Idiomas'}]},
  { id:'sau', name:'Saúde', color:'#FF375F', x:215, y:430, subs:[
    {id:'exames',name:'Exames'},{id:'trat',name:'Tratamentos'},{id:'melhorar',name:'Pontos a melhorar'},{id:'consultas',name:'Consultas'},{id:'suple',name:'Suplementos'}]},
  { id:'tra', name:'Trabalho', color:'#FFD60A', x:785, y:430, subs:[
    {id:'baruk',name:'Baruk Store'},{id:'software',name:'Software'},{id:'eixo',name:'Eixo · DRE'}]},
  { id:'esp', name:'Esportes', color:'#FF9F0A', x:335, y:585, subs:[
    {id:'treinos',name:'Treinos'},{id:'corpo',name:'Evolução corporal'},{id:'metas',name:'Metas'},{id:'personal',name:'Personal'}]},
  { id:'fam', name:'Família', color:'#C277FF', x:665, y:585, subs:[
    {id:'thais',name:'Thais'},{id:'joao',name:'João'},{id:'pais',name:'Pais'},{id:'datas',name:'Datas e eventos'},{id:'pets',name:'Pets'}]},
  { id:'pes', name:'Pessoal', color:'#2DD4BF', x:500, y:165, subs:[
    {id:'comp',name:'Compromissos'},{id:'cuidados',name:'Cuidados pessoais'}]}
],
// Agenda -> área/galho. Vale a primeira regra cujo texto (título + local) começa alguma palavra.
// Sem regra, vale o calendário de origem. Editável no Firestore (users/{uid}/cortex/config).
regras: [
  {area:'sau',sub:'exames',palavras:['exame','coleta','ressonância','ultrassom','tomografia','laboratório','hemograma','raio x','raio-x','eletrocardiograma','ecocardiograma']},
  {area:'sau',sub:'consultas',palavras:['consulta','médico','dentista','cardiologista','dermatologista','ortopedista','oftalmologista','nutricionista','psicólogo','psiquiatra','urologista','retorno']},
  {area:'sau',sub:'trat',palavras:['fisioterapia','terapia','tratamento']},
  {area:'esp',sub:'personal',palavras:['personal']},
  {area:'esp',sub:'treinos',palavras:['treino','academia','musculação','corrida','natação','pilates','crossfit','jiu']},
  {area:'est',sub:'idiomas',palavras:['inglês','espanhol','idioma']},
  {area:'est',sub:'cursos',palavras:['aula','curso','prova','faculdade','workshop']},
  {area:'fam',sub:'datas',palavras:['aniversário','casamento','formatura','festa']},
  {area:'fam',sub:'thais',palavras:['thais']},
  {area:'tra',sub:'baruk',palavras:['reunião','cliente','fornecedor']},
  {area:'pes',sub:'cuidados',palavras:['barbeiro','cabeleireiro','manicure','massagem','salão','depilação']}
],
calendarios: { 'Pessoal':{area:'pes',sub:'comp'}, 'Baruk':{area:'tra',sub:'baruk'}, 'Espaçolaser':{area:'pes',sub:'cuidados'} }
};

// Documentos antigos ganham o que faltar (v2: Pessoal, regras, calendários; v3: galho Eixo em
// Trabalho) sem perder nada do que já existe.
function upgradeConfig(cfg) {
  if ((cfg.versao || 1) >= 4) return cfg;
  const out = { ...cfg, versao: 4, areas: [...(cfg.areas || [])] };
  if (!out.areas.some(a => a.id === 'pes')) out.areas.push(DEFAULT_CONFIG.areas.find(a => a.id === 'pes'));
  if (!out.regras) out.regras = DEFAULT_CONFIG.regras;
  if (!out.calendarios) out.calendarios = DEFAULT_CONFIG.calendarios;
  out.areas = out.areas.map(a => a.id === 'tra' && !(a.subs || []).some(x => x.id === 'eixo')
    ? { ...a, subs: [...(a.subs || []), { id: 'eixo', name: 'Eixo · DRE' }] } : a);
  // v4: Rep. Oliveira e Molda 3D saem de Trabalho por enquanto (para voltar, é só recriar o galho
  // no documento users/{uid}/cortex/config; id 'oliveira' e 'molda').
  out.areas = out.areas.map(a => a.id === 'tra'
    ? { ...a, subs: (a.subs || []).filter(x => x.id !== 'oliveira' && x.id !== 'molda') } : a);
  return out;
}

const $ = id => document.getElementById(id);
const loginEl = $('login'), errEl = $('lErr');
const showErr = m => { errEl.textContent = m || ''; };
const MSG = {
  'auth/invalid-credential':'E-mail ou senha incorretos.', 'auth/invalid-email':'E-mail inválido.',
  'auth/too-many-requests':'Muitas tentativas. Aguarde um pouco.', 'auth/popup-closed-by-user':'Login cancelado.',
  'auth/unauthorized-domain':'Domínio não autorizado no Firebase Auth.', 'auth/network-request-failed':'Sem conexão.'
};
const errMsg = e => MSG[e.code] || `Erro: ${e.code || e.message}`;

if (!firebaseConfig.apiKey) {
  loginEl.hidden = false;
  showErr('Falta preencher firebase-config.js (apiKey e appId).');
} else {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app), db = getFirestore(app);

  async function loadConfig(uid) {
    const ref = doc(db, 'users', uid, 'cortex', 'config');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const atual = snap.data(), novo = upgradeConfig(atual);
      if (novo !== atual) { try { await setDoc(ref, novo); } catch (e) { console.warn('config não atualizada', e.code || e.message); } }
      return novo;
    }
    await setDoc(ref, DEFAULT_CONFIG);
    return DEFAULT_CONFIG;
  }

  // Exames (Saúde > Exames): users/{uid}/cortex_exames/{id}. Coleção própria do Córtex.
  const exCol = () => collection(db, 'users', auth.currentUser.uid, 'cortex_exames');
  window.cortexExames = {
    async list() {
      const snap = await getDocs(exCol());
      return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => String(x.data).localeCompare(String(y.data)));
    },
    async save(ex) {
      const ref = await addDoc(exCol(), { ...ex, criadoEm: new Date().toISOString() });
      return ref.id;
    },
    async remove(id) { await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'cortex_exames', id)); }
  };

  // Resumo financeiro: gravado pela Secretina em users/{uid}/resumo/AAAA-MM. O Córtex só LÊ.
  window.cortexResumo = {
    async get(mesKey) {
      const snap = await getDoc(doc(db, 'users', auth.currentUser.uid, 'resumo', mesKey));
      if (!snap.exists()) return null;
      const d = snap.data();
      if (d.geradoEm && d.geradoEm.toDate) d.geradoEm = d.geradoEm.toDate().toISOString();
      return d;
    }
  };

  // Eixo: OUTRO projeto Firebase (eixo-ac8e0), com login próprio. O Córtex só LÊ o resumo que o
  // próprio Eixo grava em relatorios/cortex-AAAA-MM. A sessão fica no navegador (o app nunca guarda senha).
  let eixo = null;
  const eixoApp = () => {
    if (eixo) return eixo;
    if (!eixoConfig.apiKey) return null;
    const app = initializeApp(eixoConfig, 'eixo');
    eixo = { auth: getAuth(app), db: getFirestore(app) };
    return eixo;
  };
  window.cortexEixo = {
    configurado: !!eixoConfig.apiKey,
    async usuario() { const e = eixoApp(); if (!e) return null; await e.auth.authStateReady(); return e.auth.currentUser; },
    async entrar(email, senha) { const e = eixoApp(); if (!e) throw new Error('sem config'); await signInWithEmailAndPassword(e.auth, email, senha); },
    async sair() { const e = eixoApp(); if (e) await signOut(e.auth); },
    async resumo(mes) {
      const e = eixoApp(); if (!e) return null;
      const snap = await getDoc(doc(e.db, 'relatorios', 'cortex-' + mes));
      if (!snap.exists()) return null;
      const d = snap.data();
      if (d.geradoEm && d.geradoEm.toDate) d.geradoEm = d.geradoEm.toDate().toISOString();
      return d;
    }
  };

  // Agenda: o Worker valida o ID token e só responde ao dono. URL pública, sem segredo.
  const AGENDA_URL = 'https://cortex-agenda.mycortex.workers.dev/';
  window.cortexLoadAgenda = async (dias = 14) => {
    if (!auth.currentUser) throw new Error('sem login');
    const token = await auth.currentUser.getIdToken();
    const r = await fetch(`${AGENDA_URL}?dias=${dias}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) {
      let m = ''; try { m = (await r.json()).motivo || ''; } catch {}
      throw new Error(r.status === 401 ? `não autorizado${m ? ' (' + m + ')' : ''}` : `erro ${r.status}`);
    }
    return r.json();
  };

  onAuthStateChanged(auth, async user => {
    if (!user) { loginEl.hidden = false; window.stopCortex && window.stopCortex(); return; }
    try {
      const cfg = await loadConfig(user.uid);
      loginEl.hidden = true; showErr('');
      window.startCortex(cfg);
    } catch (e) {
      loginEl.hidden = false;
      showErr(e.code === 'permission-denied'
        ? 'Sem permissão para ler users/{uid}/cortex/config. As regras do Firestore precisam liberar essa coleção.'
        : errMsg(e));
      console.error(e);
    }
  });

  $('loginForm').addEventListener('submit', async ev => {
    ev.preventDefault(); showErr('');
    try { await signInWithEmailAndPassword(auth, $('lEmail').value.trim(), $('lPass').value); }
    catch (e) { showErr(errMsg(e)); }
  });
  $('lGoogle').addEventListener('click', async () => {
    showErr('');
    try { await signInWithPopup(auth, new GoogleAuthProvider()); } catch (e) { showErr(errMsg(e)); }
  });
  $('logout').addEventListener('click', async () => { try { await window.cortexEixo.sair(); } catch {} signOut(auth); });
}
