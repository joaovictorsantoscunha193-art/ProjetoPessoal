// ===== ELEMENTOS DA PÁGINA =====
const botoesTopo = document.getElementById("botoes-topo");
const campoBusca = document.getElementById("campo-busca");
const btnFiltrar = document.getElementById("btn-filtrar");
const listaTags = document.getElementById("lista-tags");
const galeria = document.getElementById("galeria");
const contagem = document.getElementById("contagem-obras");
const areaMais = document.getElementById("mais-obras");
const btnMais = document.getElementById("btn-mais");

const POR_VEZ = 4; // a página inicial mostra só 4 obras e libera mais sob demanda
let limite = POR_VEZ;
let desenhadas = 0; // quantas já estavam na tela (só as novas ganham animação)

const janelaEntrar = document.getElementById("janela-entrar");
const janelaRegistrar = document.getElementById("janela-registrar");
const formEntrar = document.getElementById("form-entrar");
const formRegistrar = document.getElementById("form-registrar");

let artes = []; // vem do banco de dados
const tags = ["Tradicional", "Digital", "Anime", "Pixel Art"];
let tagSelecionada = ""; // nenhuma tag escolhida no começo


// =====================================================
// GALERIA E BUSCA
// =====================================================

// busca as obras na API
async function carregarArtes() {
  // primeiro mostra a lista guardada, para a tela não ficar vazia
  const guardada = sessionStorage.getItem("obras");
  if (guardada) {
    artes = JSON.parse(guardada);
    mostrarArtes();
  }

  // depois busca a lista nova no servidor
  try {
    const resposta = await fetch(API + "/obras");
    if (!resposta.ok) throw new Error();
    const nova = await resposta.text();
    if (nova === guardada) return; // nada mudou
    sessionStorage.setItem("obras", nova);
    artes = JSON.parse(nova);
  } catch {
    if (guardada) return;
    artes = [];
  }
  mostrarArtes();
}

function mostrarArtes() {
  const texto = campoBusca.value.toLowerCase();
  galeria.innerHTML = "";

  const encontradas = artes.filter((arte) => {
    const achouTexto =
      arte.titulo.toLowerCase().includes(texto) ||
      `${arte.artista.nome} ${arte.artista.apelido || ""}`.toLowerCase().includes(texto);
    const achouTag = tagSelecionada === "" || arte.categoria === tagSelecionada;
    return achouTexto && achouTag;
  });

  encontradas.slice(0, limite).forEach((arte, i) => {
    const cartao = criarCartao(arte);
    if (i >= desenhadas) {
      cartao.classList.add("entrando");
      cartao.style.setProperty("--i", i - desenhadas);
    }
    galeria.appendChild(cartao);
  });
  desenhadas = Math.min(encontradas.length, limite);

  if (!encontradas.length) galeria.textContent = "Nenhuma arte encontrada.";
  contagem.textContent = encontradas.length > POR_VEZ ? `Mostrando ${desenhadas} de ${encontradas.length}` : "";
  areaMais.classList.toggle("escondido", encontradas.length <= limite);
}

// muda a busca ou a categoria: volta para as 4 primeiras
function recomecarGaleria() {
  limite = POR_VEZ;
  desenhadas = 0;
  mostrarArtes();
}

btnMais.addEventListener("click", () => {
  limite += POR_VEZ;
  mostrarArtes();
});

function mostrarTags() {
  listaTags.innerHTML = "";

  for (const tag of tags) {
    const botao = document.createElement("button");
    botao.textContent = tag;

    if (tag === tagSelecionada) {
      botao.classList.add("ativa");
    }

    // clicar na tag escolhe ela (clicar de novo tira)
    botao.addEventListener("click", () => {
      tagSelecionada = tagSelecionada === tag ? "" : tag;
      mostrarTags();
      recomecarGaleria();
    });

    listaTags.appendChild(botao);
  }
}

campoBusca.addEventListener("input", recomecarGaleria);

btnFiltrar.addEventListener("click", () => {
  listaTags.classList.toggle("escondido");
});


// =====================================================
// JANELAS (ENTRAR / REGISTRAR)
// =====================================================

function abrirJanela(janela) {
  janela.classList.remove("escondido");
}

function fecharJanelas() {
  janelaEntrar.classList.add("escondido");
  janelaRegistrar.classList.add("escondido");
}

for (const botao of document.querySelectorAll(".fechar")) {
  botao.addEventListener("click", fecharJanelas);
}


// =====================================================
// TOPO (muda se o usuário estiver logado)
// =====================================================

function mostrarTopo() {
  const usuario = pegarUsuario();

  if (usuario) {
    // usuário logado
    botoesTopo.innerHTML = `
      <span id="nome-topo"></span>
      <button id="btn-painel">Meu painel</button>
      <button id="btn-sair" class="escuro">Sair</button>
    `;
    document.getElementById("nome-topo").textContent = "Olá, " + usuario.nome;
    document.getElementById("btn-painel").addEventListener("click", irParaPainel);
    document.getElementById("btn-sair").addEventListener("click", sair);
  } else {
    // usuário deslogado
    botoesTopo.innerHTML = `
      <button id="btn-entrar">Entrar</button>
      <button id="btn-registrar" class="escuro">Registrar</button>
    `;
    document.getElementById("btn-entrar").addEventListener("click", () => abrirJanela(janelaEntrar));
    document.getElementById("btn-registrar").addEventListener("click", () => abrirJanela(janelaRegistrar));
  }
}


// =====================================================
// CADASTRO E LOGIN (conversa com a API)
// =====================================================

// guarda o token e o usuário e leva para o painel
function salvarLogin(resposta) {
  localStorage.setItem("token", resposta.token);
  localStorage.setItem("usuario", JSON.stringify(resposta.usuario));
  irParaPainel();
}

// ----- CADASTRO -----
formRegistrar.addEventListener("submit", async (evento) => {
  evento.preventDefault(); // não deixa a página recarregar
  const mensagem = document.getElementById("msg-registrar");

  const dados = {
    nome: document.getElementById("reg-nome").value,
    cpf: document.getElementById("reg-cpf").value,
    email: document.getElementById("reg-email").value,
    telefone: document.getElementById("reg-telefone").value,
    senha: document.getElementById("reg-senha").value,
    tipo: document.getElementById("reg-tipo").value,
  };

  try {
    const resposta = await fetch(API + "/auth/cadastro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
    });
    const resultado = await resposta.json();

    if (!resposta.ok) {
      mensagem.textContent = resultado.erro;
      return;
    }
    salvarLogin(resultado);
  } catch {
    mensagem.textContent = "Não foi possível conectar ao servidor";
  }
});

// ----- LOGIN -----
formEntrar.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const mensagem = document.getElementById("msg-entrar");

  const dados = {
    login: document.getElementById("entrar-login").value,
    senha: document.getElementById("entrar-senha").value,
  };

  try {
    const resposta = await fetch(API + "/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
    });
    const resultado = await resposta.json();

    if (!resposta.ok) {
      mensagem.textContent = resultado.erro;
      return;
    }
    salvarLogin(resultado);
  } catch {
    mensagem.textContent = "Não foi possível conectar ao servidor";
  }
});


// =====================================================
// INICIAR A PÁGINA
// =====================================================
mostrarTags();
carregarArtes();
mostrarTopo();