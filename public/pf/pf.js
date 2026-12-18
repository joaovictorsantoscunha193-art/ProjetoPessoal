// ===== PF: PORTFÓLIO E COMPRAS =====
// precisa ser carregado DEPOIS do comum.js

function autenticacaoPf() {
  return { Authorization: "Bearer " + pegarToken() };
}

// =====================================================
// SELO "VERIFICADA" NOS CARTÕES
// =====================================================
const criarCartaoOriginal = criarCartao;
criarCartao = function (obra, aoApagar) {
  const cartao = criarCartaoOriginal(obra, aoApagar);
  const qtd = obra._count ? obra._count.etapas : 0;
  if (qtd > 0) cartao.append(criarElemento("span", "✔ Verificada", "selo-pf")); // fica sobre a imagem
  return cartao;
};

// =====================================================
// JANELA DE DETALHES: LINK DO ARTISTA + PROCESSO
// =====================================================
const abrirDetalhesOriginal = abrirDetalhes;
abrirDetalhes = function (obra) {
  abrirDetalhesOriginal(obra);
  const janela = document.querySelector("dialog.detalhes");
  if (!janela) return;

  const comprar = [...janela.querySelectorAll("button")].find((b) => b.textContent === "Comprar");
  const link = criarElemento("a", "Ver perfil e portfólio do artista", "link-artista");
  link.href = "pf/artista-perfil.html?id=" + obra.artistaId;
  const processo = criarElemento("section", "", "processo");

  if (comprar) comprar.before(link, processo);
  else janela.append(link, processo);
  carregarProcesso(obra.id, processo);
};

async function carregarProcesso(id, caixa) {
  try {
    const resposta = await fetch(API + "/obras/" + id);
    if (!resposta.ok) return;
    const { etapas } = await resposta.json();

    if (!etapas.length) {
      caixa.append(criarElemento("p", "Esta obra ainda não tem provas do processo (não verificada).", "aviso-verificacao"));
      return;
    }
    caixa.append(criarElemento("h3", "✔ Verificada · processo da arte"));
    caixa.append(criarListaEtapas(etapas));
  } catch {
    // sem conexão: a janela abre sem o processo
  }
}

// grade de etapas; aoApagar é opcional (só o artista usa)
function criarListaEtapas(etapas, aoApagar) {
  const lista = criarElemento("div", "", "etapas");
  for (const etapa of etapas) {
    const item = criarElemento("figure");
    const imagem = criarElemento("img");
    imagem.src = etapa.imagemUrl;
    imagem.alt = "Etapa do processo";
    const data = new Date(etapa.criadoEm).toLocaleDateString("pt-BR");
    item.append(imagem, criarElemento("figcaption", data + (etapa.descricao ? " · " + etapa.descricao : "")));

    if (aoApagar) {
      const apagar = criarElemento("button", "Apagar", "apagar");
      apagar.addEventListener("click", () => aoApagar(etapa.id));
      item.append(apagar);
    }
    lista.append(item);
  }
  return lista;
}

// =====================================================
// COMPRAR (substitui a função do comum.js)
// =====================================================
async function comprarObra(id, botao, aviso) {
  if (!pegarToken()) {
    aviso.textContent = "Entre na sua conta para comprar.";
    return;
  }
  const confirmou = await perguntar({
    titulo: "Confirmar compra?",
    texto: "O pagamento (simulado) fica retido pelo Pickart. O artista só recebe quando você confirmar o recebimento, ou automaticamente após 3 dias.",
    confirmar: "Pagar",
  });
  if (confirmou === null) return;

  botao.disabled = true;
  try {
    const resposta = await fetch(API + "/obras/" + id + "/comprar", { method: "POST", headers: autenticacaoPf() });
    const resultado = await resposta.json();
    if (resposta.ok) {
      await perguntar({
        titulo: "Pagamento retido!",
        texto: "Quando estiver tudo certo, confirme o recebimento em Minhas compras para liberar o valor ao artista.",
        confirmar: "Ver minhas compras",
        semCancelar: true,
      });
      irParaPainel();
      return;
    }
    aviso.textContent = resultado.erro;
    botao.disabled = false;
  } catch {
    aviso.textContent = "Não foi possível conectar ao servidor";
    botao.disabled = false;
  }
}

// =====================================================
// MINHAS COMPRAS (substitui a função do comum.js)
// =====================================================
async function carregarCompras() {
  const resposta = await fetch(API + "/pf/compras", { headers: autenticacaoPf() });
  if (!resposta.ok) return;
  const compras = await resposta.json();
  pfContar("compras", compras.length);

  const lista = criarElemento("section", "", "grade");
  lista.textContent = compras.length ? "" : "Nenhuma compra ainda.";

  for (const p of compras) {
    const cartao = criarCartao({ ...p.obra, preco: p.preco, vendida: true });
    const retido = !p.liberadoEm;

    // bloco com a situação da compra, separado do resto do cartão
    const bloco = criarElemento("div", "", "venda-pf");
    bloco.append(
      pfEstado(retido ? "Pagamento retido" : "Concluída", retido ? "retido" : "liberado"),
      pfDado("Comprada em", pfData(p.criadoEm))
    );
    if (retido && p.liberarEm) bloco.append(pfDado("Libera até", pfData(p.liberarEm)));

    if (retido) {
      const confirmar = criarElemento("button", "Confirmar recebimento", "escuro");
      confirmar.addEventListener("click", (e) => {
        e.stopPropagation();
        confirmarCompra(p.id);
      });
      bloco.append(confirmar);
    }
    const recibo = criarElemento("button", "Recibo e histórico");
    recibo.addEventListener("click", (e) => {
      e.stopPropagation();
      abrirRecibo(p);
    });
    bloco.append(recibo);

    if (p.obra.imagemUrl) bloco.append(pfBotaoBaixar(p.obra));
    const descartar = criarElemento("button", "Descartar", "perigo");
    descartar.addEventListener("click", (e) => {
      e.stopPropagation();
      descartarCompra(p);
    });
    bloco.append(descartar);

    cartao.querySelector(".info").append(bloco);
    lista.append(cartao);
  }
  const destino = document.getElementById("aba-compras") || document.querySelector("main");
  destino.append(lista);
}

async function confirmarCompra(id) {
  const ok = await perguntar({
    titulo: "Confirmar recebimento?",
    texto: "O valor será liberado ao artista e não dá para desfazer.",
    confirmar: "Confirmar",
  });
  if (ok === null) return;
  const resposta = await fetch(API + "/pf/compras/" + id + "/confirmar", { method: "POST", headers: autenticacaoPf() });
  if (!resposta.ok) await mostrarMensagem((await resposta.json()).erro);
  location.reload();
}

// link que baixa a imagem comprada, com o título da obra como nome do arquivo
function pfBotaoBaixar(obra) {
  const link = criarElemento("a", "Baixar imagem", "baixar-pf");
  link.href = obra.imagemUrl;
  const extensao = obra.imagemUrl.match(/\.(jpg|jpeg|png|webp|gif)$/i)?.[0] || "";
  link.download = obra.titulo.replace(/[\\/:*?"<>|]/g, "-") + extensao;
  link.addEventListener("click", (e) => e.stopPropagation()); // não abre os detalhes
  return link;
}

async function descartarCompra(pedido) {
  const ok = await perguntar({
    titulo: "Descartar esta arte?",
    texto:
      `"${pedido.obra.titulo}" sai das suas compras e volta para o artista. ` +
      (pedido.liberadoEm ? "O valor já foi liberado e não será devolvido." : "O pagamento retido será devolvido (simulado).") +
      " Se quiser guardar a imagem, baixe antes.",
    confirmar: "Descartar",
    perigo: true,
  });
  if (ok === null) return;
  const resposta = await fetch(API + "/pf/compras/" + pedido.id + "/descartar", { method: "POST", headers: autenticacaoPf() });
  if (!resposta.ok) await mostrarMensagem((await resposta.json()).erro);
  location.reload();
}

// pedido precisa ter: id, preco, liberadoEm, eventos e obra (com artista)
function abrirRecibo(pedido) {
  const dataHora = (d) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  const { obra, liberadoEm } = pedido;
  const { janela, rodape } = pfJanela("recibo-pf");

  const topo = criarElemento("header", "", "recibo-topo");
  topo.append(
    criarElemento("strong", "PICKART"),
    criarElemento("span", "Recibo nº " + String(pedido.id).padStart(5, "0"))
  );

  const item = criarElemento("div", "", "recibo-obra");
  if (obra.imagemUrl) {
    const imagem = criarElemento("img");
    imagem.src = obra.imagemUrl;
    imagem.alt = "";
    item.append(imagem);
  }
  const nomes = criarElemento("div");
  nomes.append(criarElemento("h3", obra.titulo), criarElemento("small", "por " + (obra.artista.apelido || obra.artista.nome)));
  item.append(nomes);

  const total = criarElemento("div", "", "recibo-total");
  total.append(
    criarElemento("span", "Valor"),
    criarElemento("strong", formatarPreco(pedido.preco)),
    pfEstado(liberadoEm ? "Concluída · valor liberado" : "Pagamento retido", liberadoEm ? "liberado" : "retido")
  );

  const historico = criarElemento("ol", "", "recibo-historico");
  for (const e of pedido.eventos || []) {
    const passo = criarElemento("li");
    passo.append(criarElemento("small", dataHora(e.criadoEm)), criarElemento("span", e.texto));
    historico.append(passo);
  }

  rodape.before(
    topo,
    item,
    total,
    pfDado("Comprador", pedido.comprador ? pedido.comprador.nome : pegarUsuario().nome),
    pfDado("Comprada em", dataHora(pedido.criadoEm)),
    criarElemento("h4", "Histórico"),
    historico
  );
  janela.showModal();
}

// janela simples com botão Fechar; o conteúdo entra antes do rodapé
function pfJanela(classe) {
  const janela = criarElemento("dialog", "", "pergunta " + classe);
  janela.addEventListener("close", () => janela.remove());
  const rodape = criarElemento("div", "", "pergunta-botoes");
  const fechar = criarElemento("button", "Fechar", "escuro");
  fechar.addEventListener("click", () => janela.close());
  rodape.append(fechar);
  janela.append(rodape);
  document.body.append(janela);
  return { janela, rodape };
}

// =====================================================
// PAINEL DO ARTISTA (chamados pelo artista.js)
// =====================================================

// vendida: comprador, situação do pagamento e recibo
function pfDadosVenda(cartao, obra) {
  const pedido = obra.pedidos[0];
  const info = cartao.querySelector(".info");

  // tira o texto solto do artista.js e a etiqueta do artista (o artista é você)
  const solto = info.lastElementChild;
  if (solto && solto.tagName === "P") solto.remove();
  const autor = cartao.querySelector(".autor");
  if (autor) autor.remove();

  const liberado = !!pedido.liberadoEm;
  const bloco = criarElemento("div", "", "venda-pf");
  bloco.append(
    pfEstado(liberado ? "Valor liberado" : "Valor retido", liberado ? "liberado" : "retido"),
    pfDado("Comprador", pedido.comprador.nome),
    pfDado("Contato", pedido.comprador.email),
    pfDado("Comprada em", pfData(pedido.criadoEm))
  );
  if (!liberado && pedido.liberarEm) bloco.append(pfDado("Libera até", pfData(pedido.liberarEm)));

  const recibo = criarElemento("button", "Recibo e histórico");
  recibo.addEventListener("click", (e) => {
    e.stopPropagation();
    abrirRecibo({ ...pedido, obra });
  });
  bloco.append(recibo);
  info.append(bloco);
}

// à venda: botão das etapas
function pfBotaoEtapas(cartao, obra) {
  const botao = criarElemento("button", `Etapas do processo (${obra._count.etapas})`);
  botao.addEventListener("click", (e) => {
    e.stopPropagation();
    abrirEtapas(obra.id);
  });
  cartao.querySelector(".info").append(botao);
}

async function abrirEtapas(obraId) {
  const obra = await (await fetch(API + "/obras/" + obraId)).json();

  const janela = criarElemento("dialog", "", "detalhes");
  janela.addEventListener("close", () => janela.remove());
  const fechar = criarElemento("button", "Fechar");
  fechar.addEventListener("click", () => janela.close());
  janela.append(
    fechar,
    criarElemento("h2", "Etapas: " + obra.titulo),
    criarElemento("p", "Poste fotos ou prints do esboço, da linha e da cor. A obra só pode ser vendida com pelo menos 1 etapa.")
  );

  // recarrega tudo depois de qualquer mudança
  async function atualizar() {
    janela.close();
    await carregarPortfolio();
    abrirEtapas(obraId);
  }

  janela.append(
    criarListaEtapas(obra.etapas, async (etapaId) => {
      await fetch(API + "/obras/etapas/" + etapaId, { method: "DELETE", headers: autenticacaoPf() });
      atualizar();
    })
  );

  // formulário da nova etapa
  const form = criarElemento("form", "", "formulario");
  const arquivo = criarElemento("input");
  arquivo.type = "file";
  arquivo.accept = "image/jpeg,image/png,image/webp,image/gif";
  arquivo.required = true;
  const descricao = criarElemento("input");
  descricao.placeholder = "O que é esta etapa? (opcional)";
  const erro = criarElemento("p", "", "mensagem");
  const enviar = criarElemento("button", "Adicionar etapa", "escuro");
  enviar.type = "submit";
  form.append(arquivo, descricao, erro, enviar);

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const dados = new FormData();
    dados.append("imagem", arquivo.files[0]);
    if (descricao.value !== "") dados.append("descricao", descricao.value);

    const r = await fetch(API + "/obras/" + obraId + "/etapas", { method: "POST", headers: autenticacaoPf(), body: dados });
    if (!r.ok) {
      erro.textContent = (await r.json()).erro;
      return;
    }
    atualizar();
  });
  janela.append(form);

  document.body.append(janela);
  janela.showModal();
}

// =====================================================
// AVISOS (botão no menu)
// =====================================================
document.addEventListener("DOMContentLoaded", async () => {
  const topo = document.getElementById("botoes-topo");
  if (!topo || !pegarToken() || !pegarUsuario()) return;

  const botao = criarElemento("button", "Avisos");
  if (topo.lastElementChild) topo.lastElementChild.before(botao);
  else topo.append(botao);

  const resposta = await fetch(API + "/pf/avisos", { headers: autenticacaoPf() });
  if (!resposta.ok) return;
  let { lista, naoLidas } = await resposta.json();
  botao.textContent = naoLidas ? `Avisos (${naoLidas})` : "Avisos";

  botao.addEventListener("click", () => {
    const { janela, rodape } = pfJanela("avisos-pf");
    const itens = criarElemento("ul");
    for (const a of lista) {
      const item = criarElemento("li", "", a.lida ? "" : "novo");
      item.append(criarElemento("small", pfData(a.criadoEm)), criarElemento("span", a.texto));
      itens.append(item);
    }
    const vazio = criarElemento("p", "Nenhum aviso por enquanto.");
    rodape.before(criarElemento("h3", "Avisos"), lista.length ? itens : vazio);

    if (lista.length) {
      const limpar = criarElemento("button", "Limpar avisos");
      limpar.addEventListener("click", async () => {
        const r = await fetch(API + "/pf/avisos", { method: "DELETE", headers: autenticacaoPf() });
        if (!r.ok) return mostrarMensagem("Não foi possível limpar os avisos");
        lista = [];
        itens.replaceWith(vazio);
        limpar.remove();
      });
      rodape.prepend(limpar);
    }

    janela.addEventListener("close", async () => {
      botao.textContent = "Avisos";
      lista.forEach((a) => (a.lida = true));
      await fetch(API + "/pf/avisos/lidas", { method: "POST", headers: autenticacaoPf() });
    });
    janela.showModal();
  });
});


// =====================================================
// ETIQUETA DE SITUAÇÃO
// tipo: retido | liberado | aberta | andamento | concluida | cancelada
// =====================================================
function pfEstado(texto, tipo) {
  const faixa = criarElemento("div", "", "estado-pf");
  faixa.append(criarElemento("span", texto, "status-pf " + tipo));
  return faixa;
}

// =====================================================
// PEQUENAS PEÇAS DOS CARTÕES
// =====================================================
function pfData(d) {
  return new Date(d).toLocaleDateString("pt-BR");
}

// linha "rótulo ........ valor"
function pfDado(rotulo, valor) {
  const linha = criarElemento("div", "", "dado-pf");
  linha.append(criarElemento("span", rotulo), criarElemento("strong", valor));
  return linha;
}

// número ao lado do nome da seção (some se for 0)
function pfContar(id, n) {
  const marca = document.querySelector(`.secao-pf[data-id="${id}"] .contagem-pf`);
  if (marca) marca.textContent = n > 0 ? n : "";
}

// =====================================================
// SEÇÕES DOS PAINÉIS (uma abaixo da outra, recolhíveis)
// =====================================================
// ícones simples (desenhos fixos, escritos aqui no código)
const iconesPf = {
  portfolio: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m4 18 5-5 4 4 3-3 4 4"/></svg>',
  vendidas: '<svg viewBox="0 0 24 24"><path d="M20 12 12 20 4 12V4h8z"/><circle cx="8.5" cy="8.5" r="1.3"/></svg>',
  compras: '<svg viewBox="0 0 24 24"><path d="M6 8h12l-1 12H7z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>',
  comissoes: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/></svg>',
  galeria: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
};

// secoes = [{ id, nome, descricao, icone, elementos, observar, aoAbrir(corpo) }]
function pfMontarSecoes(secoes) {
  const titulo = document.querySelector("main .titulo-pagina");
  if (!titulo) return;

  let guardadas = null; // quais estavam abertas (o F5 não fecha tudo)
  try {
    guardadas = JSON.parse(sessionStorage.getItem("pfAbertas"));
  } catch {}

  const lista = criarElemento("div", "", "secoes-pf");
  for (const s of secoes) {
    const bloco = criarElemento("details", "", "secao-pf");
    const corpo = criarElemento("div", "", "secao-corpo");
    corpo.id = "aba-" + s.id;
    corpo.append(...s.elementos.filter(Boolean)); // move os elementos que já existem na página

    // cabeçalho: ícone, nome + descrição, contagem e seta
    const resumo = criarElemento("summary");
    const icone = criarElemento("span", "", "icone-pf");
    icone.innerHTML = iconesPf[s.id] || "";
    const textos = criarElemento("span", "", "textos-pf");
    textos.append(criarElemento("strong", s.nome), criarElemento("small", s.descricao));
    resumo.append(icone, textos, criarElemento("span", "", "contagem-pf"), criarElemento("span", "", "seta-pf"));

    bloco.append(resumo, corpo);
    bloco.dataset.id = s.id;
    bloco.addEventListener("toggle", () => {
      const abertas = [...lista.querySelectorAll("details[open]")].map((d) => d.dataset.id);
      try {
        sessionStorage.setItem("pfAbertas", JSON.stringify(abertas));
      } catch {}
      if (bloco.open && s.aoAbrir) s.aoAbrir(corpo);
    });
    lista.append(bloco);
    s.bloco = bloco;

    // seções com cartões: a contagem acompanha o que aparece na tela
    if (s.observar) {
      const contar = () => pfContar(s.id, s.observar.querySelectorAll(".arte").length);
      new MutationObserver(contar).observe(s.observar, { childList: true });
    }
  }
  titulo.after(lista);

  // abre as que estavam abertas (ou só a primeira)
  for (const s of secoes) s.bloco.open = Array.isArray(guardadas) ? guardadas.includes(s.id) : s === secoes[0];
}

const paginaPf = location.pathname.split("/").pop();

// ----- painel do artista -----
if (paginaPf === "artista.html" && document.getElementById("form-obra")) {
  const portfolio = document.getElementById("portfolio");
  const vendidas = document.getElementById("vendidas");

  // o formulário de postagem fica recolhido, no meio da seção
  const form = document.getElementById("form-obra");
  const recolher = criarElemento("details", "", "postar-pf");
  recolher.append(criarElemento("summary", "+ Nova postagem"));
  form.before(recolher);
  recolher.append(form);
  portfolio.previousElementSibling.remove(); // o título "Meu portfólio" agora é o nome da seção

  pfMontarSecoes([
    { id: "portfolio", nome: "Meu portfólio", descricao: "Suas obras, etapas do processo e novas postagens", elementos: [recolher, portfolio], observar: portfolio },
    { id: "vendidas", nome: "Vendidas", descricao: "Quem comprou e a situação do pagamento", elementos: [document.getElementById("titulo-vendidas"), vendidas], observar: vendidas },
    { id: "compras", nome: "Minhas compras", descricao: "Obras que você comprou e seus recibos", elementos: [] },
    { id: "comissoes", nome: "Comissões", descricao: "Pedidos que você pegou e os que você fez", elementos: [], aoAbrir: (corpo) => pfCarregarComissoes(corpo, true) },
  ]);
  document.getElementById("titulo-vendidas").hidden = true; // o nome da seção já diz isso
  pfContarComissoes();
}

// ----- painel do cliente -----
if (paginaPf === "cliente.html" && document.getElementById("galeria")) {
  pfMontarSecoes([
    { id: "galeria", nome: "Galeria", descricao: "Explore e busque obras de todos os artistas", elementos: [document.querySelector("main .busca"), document.getElementById("galeria")] },
    { id: "compras", nome: "Minhas compras", descricao: "Obras que você comprou e seus recibos", elementos: [] },
    { id: "comissoes", nome: "Minhas comissões", descricao: "Seus pedidos e qual artista pegou cada um", elementos: [], aoAbrir: (corpo) => pfCarregarComissoes(corpo, false) },
  ]);
  pfContarComissoes();
}

// =====================================================
// COMISSÕES: PEGAS (artista) E PEDIDAS (cliente)
// =====================================================
const nomesComissaoPf = { ABERTA: "Aberta", EM_ANDAMENTO: "Em andamento", ENTREGUE: "Aguardando avaliação", CONCLUIDA: "Concluída", CANCELADA: "Cancelada" };
const tipoComissaoPf = { ABERTA: "aberta", EM_ANDAMENTO: "andamento", ENTREGUE: "entregue", CONCLUIDA: "concluida", CANCELADA: "cancelada" };

// pede confirmação e cancela; devolve true se cancelou
async function pfCancelarComissao(id) {
  const ok = await perguntar({
    titulo: "Cancelar este pedido?",
    texto: "Se um artista já pegou, ele será avisado. Não dá para desfazer.",
    confirmar: "Cancelar pedido",
    perigo: true,
  });
  if (ok === null) return false;

  const resposta = await fetch(API + "/pf/comissoes/" + id + "/cancelar", { method: "POST", headers: autenticacaoPf() });
  if (!resposta.ok) throw new Error((await resposta.json()).erro);
  return true;
}

async function pfCarregarComissoes(destino, incluirPegas) {
  const resposta = await fetch(API + "/pf/comissoes/minhas", { headers: autenticacaoPf() });
  if (resposta.status === 401) return sair();
  if (!resposta.ok) {
    destino.textContent = "Não foi possível carregar as comissões.";
    return;
  }
  const { pegas, pedidas } = await resposta.json();
  pfContar("comissoes", pfAtivas(pegas, pedidas));
  const recarregar = () => pfCarregarComissoes(destino, incluirPegas);

  destino.textContent = "";
  if (incluirPegas) {
    destino.append(
      criarElemento("h3", `Comissões que peguei (${pegas.length})`, "subtitulo-pf"),
      pfListaComissoes(pegas, "pegas", recarregar)
    );
  }
  destino.append(
    criarElemento("h3", `Meus pedidos (${pedidas.length})`, "subtitulo-pf"),
    pfListaComissoes(pedidas, "pedidas", recarregar)
  );
}

// caixinha com a outra pessoa: foto, nome e contato
function pfPessoa(papel, pessoa, comLink, comContato) {
  const caixa = criarElemento("div", "", "pessoa");
  const nome = pessoa.apelido || pessoa.nome;

  if (pessoa.avatarUrl) {
    const foto = criarElemento("img");
    foto.src = pessoa.avatarUrl;
    foto.alt = "";
    caixa.append(foto);
  } else {
    caixa.append(criarElemento("span", nome[0].toUpperCase(), "inicial"));
  }

  const textos = criarElemento("div");
  textos.append(criarElemento("span", papel, "papel"));
  if (comLink) {
    const link = criarElemento("a", nome);
    link.href = "pf/artista-perfil.html?id=" + pessoa.id;
    textos.append(link);
  } else {
    textos.append(criarElemento("strong", nome));
  }
  if (comContato) textos.append(criarElemento("small", `${pessoa.email} · ${pessoa.telefone}`));
  caixa.append(textos);
  return caixa;
}

// baixa a imagem (funciona mesmo se o arquivo estiver em outro endereço)
async function pfBaixarImagem(url, nome) {
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error("Não foi possível baixar a imagem");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await resposta.blob());
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// miniaturas das referências: clicar abre a imagem inteira, com botão de baixar
// e (se aoRemover for passado) botão de remover
function pfReferencias(referencias, aoRemover, classe = "") {
  const caixa = criarElemento("div", "", "referencias " + classe);
  for (const ref of referencias) {
    const url = ref.imagemUrl.startsWith("/") ? API + ref.imagemUrl : ref.imagemUrl;
    const nome = (classe === "entrega" ? "arte-" : "referencia-") + url.split("/").pop();
    const cartao = criarElemento("div", "", "referencia");

    const link = criarElemento("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    const img = criarElemento("img");
    img.src = url;
    img.alt = classe === "entrega" ? "Arte entregue" : "Referência do pedido";
    img.loading = "lazy";
    link.append(img);
    cartao.append(link);

    const botoes = criarElemento("div", "", "ref-botoes");
    const baixar = criarElemento("button", "↓");
    baixar.type = "button";
    baixar.title = "Baixar imagem";
    baixar.setAttribute("aria-label", "Baixar imagem");
    baixar.addEventListener("click", () => pfBaixarImagem(url, nome).catch((e) => mostrarMensagem(e.message)));
    botoes.append(baixar);

    if (aoRemover) {
      const remover = criarElemento("button", "×", "perigo");
      remover.type = "button";
      remover.title = "Remover imagem";
      remover.setAttribute("aria-label", "Remover imagem");
      remover.addEventListener("click", () => aoRemover(ref));
      botoes.append(remover);
    }
    cartao.append(botoes);
    caixa.append(cartao);
  }
  return caixa;
}

// cliente remove uma referência de um pedido já publicado
async function pfRemoverReferencia(comissaoId, ref) {
  const ok = await perguntar({
    titulo: "Remover referência?",
    texto: "A imagem será apagada do pedido. Não dá para desfazer.",
    confirmar: "Remover",
    perigo: true,
  });
  if (ok === null) return false;
  const resposta = await fetch(`${API}/comissoes/${comissaoId}/referencias/${ref.id}`, { method: "DELETE", headers: autenticacaoPf() });
  if (!resposta.ok) throw new Error((await resposta.json()).erro);
  return true;
}

// =====================================================
// ENTREGA E AVALIAÇÃO DA COMISSÃO
// artista envia o desenho -> cliente confirma (com nota) ou pede ajustes
// =====================================================

// janela com formulário; devolve true se o envio deu certo
function pfAbrirDialogo({ titulo, texto, campos, confirmar, aoEnviar }) {
  return new Promise((resolver) => {
    const janela = criarElemento("dialog", "", "pergunta pergunta-larga");
    const form = criarElemento("form");
    form.method = "dialog";
    const erro = criarElemento("p", "", "mensagem");
    erro.setAttribute("role", "alert");

    const botoes = criarElemento("div", "", "pergunta-botoes");
    const cancelar = criarElemento("button", "Cancelar");
    cancelar.value = "nao";
    const ok = criarElemento("button", confirmar, "escuro");
    ok.type = "button";
    botoes.append(cancelar, ok);

    form.append(criarElemento("h3", titulo), criarElemento("p", texto), ...campos, erro, botoes);
    janela.append(form);

    ok.addEventListener("click", async () => {
      erro.textContent = "";
      ok.disabled = true;
      try {
        await aoEnviar();
        janela.close("sim");
      } catch (e) {
        erro.textContent = e.message;
        ok.disabled = false;
      }
    });
    janela.addEventListener("close", () => {
      resolver(janela.returnValue === "sim");
      janela.remove();
    });
    document.body.append(janela);
    janela.showModal();
  });
}

// artista: escolhe o desenho e envia
function pfEnviarArte(c) {
  const arquivo = criarElemento("input");
  arquivo.type = "file";
  arquivo.accept = "image/jpeg,image/png,image/webp,image/gif";
  arquivo.setAttribute("aria-label", "Imagem do desenho");
  const previa = criarElemento("img", "", "previa-entrega");
  previa.alt = "";
  previa.hidden = true;
  arquivo.addEventListener("change", () => {
    const f = arquivo.files[0];
    previa.hidden = !f;
    if (f) previa.src = URL.createObjectURL(f);
  });
  const mensagem = criarElemento("textarea");
  mensagem.placeholder = "Mensagem para o cliente (opcional)";
  mensagem.maxLength = 1000;

  return pfAbrirDialogo({
    titulo: "Concluir e enviar a arte",
    texto: "O desenho vai para " + (c.cliente ? "o cliente" : "quem pediu") + ", que confirma o recebimento e avalia seu trabalho.",
    campos: [arquivo, previa, mensagem],
    confirmar: "Enviar arte",
    aoEnviar: async () => {
      const f = arquivo.files[0];
      if (!f) throw new Error("Escolha a imagem do desenho");
      if (f.size > 20 * 1024 * 1024) throw new Error("A imagem pode ter no máximo 20 MB");
      const dados = new FormData();
      dados.append("arte", f);
      if (mensagem.value.trim()) dados.append("mensagem", mensagem.value.trim());
      // sem Content-Type: o navegador define sozinho para arquivos
      const r = await fetch(`${API}/comissoes/${c.id}/entregar`, { method: "POST", headers: autenticacaoPf(), body: dados });
      if (!r.ok) throw new Error((await r.json()).erro);
    },
  });
}

// cliente: diz se recebeu, dá a nota e comenta
function pfAvaliarEntrega(c) {
  let recebido = null;
  let nota = 0;

  const escolhas = criarElemento("div", "", "escolhas-avaliacao");
  const opcao = (icone, titulo, legenda) => {
    const b = criarElemento("button", "", "escolha");
    b.type = "button";
    b.append(criarElemento("span", icone, "icone"), criarElemento("strong", titulo), criarElemento("small", legenda));
    return b;
  };
  const sim = opcao("✓", "Recebi a arte", "Está tudo certo");
  const nao = opcao("✎", "Preciso de ajustes", "Pedir uma nova versão");
  escolhas.append(sim, nao);

  const bloco = criarElemento("div", "", "bloco-nota");
  bloco.hidden = true;
  const estrelas = criarElemento("div", "", "estrelas");
  const legendas = ["Toque para avaliar", "Ruim", "Regular", "Bom", "Muito bom", "Incrível"];
  const legendaNota = criarElemento("p", legendas[0], "legenda-nota");
  const botoesEstrela = [1, 2, 3, 4, 5].map((n) => {
    const b = criarElemento("button", "★", "estrela");
    b.type = "button";
    b.setAttribute("aria-label", `${n} ${n === 1 ? "estrela" : "estrelas"}`);
    b.addEventListener("click", () => {
      nota = n;
      desenharEstrelas();
    });
    return b;
  });
  estrelas.append(...botoesEstrela);
  bloco.append(estrelas, legendaNota);
  function desenharEstrelas() {
    legendaNota.textContent = legendas[nota];
    botoesEstrela.forEach((b, i) => {
      b.classList.toggle("ativa", i < nota);
      b.setAttribute("aria-pressed", String(i < nota));
    });
  }

  const comentario = criarElemento("textarea");
  comentario.maxLength = 1000;
  comentario.hidden = true;

  function escolher(valor) {
    recebido = valor;
    sim.classList.toggle("ativo", valor);
    nao.classList.toggle("ativo", !valor);
    sim.setAttribute("aria-pressed", String(valor));
    nao.setAttribute("aria-pressed", String(!valor));
    bloco.hidden = !valor;
    comentario.hidden = false;
    comentario.placeholder = valor ? "Comentário sobre o trabalho (opcional)" : "O que precisa ser ajustado? (obrigatório)";
  }
  sim.addEventListener("click", () => escolher(true));
  nao.addEventListener("click", () => escolher(false));

  return pfAbrirDialogo({
    titulo: "Avaliar a entrega",
    texto: "Confira a arte enviada. Se estiver tudo certo, confirme e dê uma nota; se não, peça ajustes e o artista poderá enviar de novo.",
    campos: [escolhas, bloco, comentario],
    confirmar: "Enviar avaliação",
    aoEnviar: async () => {
      if (recebido === null) throw new Error("Diga se você recebeu a arte");
      if (recebido && !nota) throw new Error("Dê uma nota de 1 a 5 estrelas");
      if (!recebido && comentario.value.trim().length < 3) throw new Error("Explique o que precisa ser ajustado");
      const r = await fetch(`${API}/comissoes/${c.id}/avaliar`, {
        method: "POST",
        headers: { ...autenticacaoPf(), "Content-Type": "application/json" },
        body: JSON.stringify({ recebido, nota: recebido ? nota : undefined, comentario: comentario.value.trim() || undefined }),
      });
      if (!r.ok) throw new Error((await r.json()).erro);
    },
  });
}

// o que mostrar e quais botões usar em cada fase da comissão
// papel: "artista" | "cliente" | null; devolve { info: [...], botoes: [...] }
function pfBlocoEntrega(c, papel, recarregar) {
  const info = [];
  const botoes = [];
  const depois = (acao) => () => acao().then((feito) => feito && recarregar()).catch((e) => mostrarMensagem(e.message));

  const caixa = criarElemento("div", "", "entrega-box");
  if (c.status === "ENTREGUE" && c.entregaUrl) {
    caixa.append(criarElemento("small", papel === "artista" ? "Arte que você enviou" : "Arte enviada pelo artista", "rotulo"));
    caixa.append(pfReferencias([{ imagemUrl: c.entregaUrl }], null, "entrega"));
    if (c.entregaMensagem) caixa.append(criarElemento("p", "“" + c.entregaMensagem + "”", "mensagem-entrega"));
    caixa.append(criarElemento("p", papel === "artista" ? "Aguardando o cliente avaliar a entrega." : "Confira a arte e avalie a entrega.", "nota"));
  }
  if (c.status === "EM_ANDAMENTO" && c.motivoRecusa && papel === "artista") {
    caixa.classList.add("ajustes");
    caixa.append(criarElemento("small", "Ajustes pedidos pelo cliente", "rotulo"));
    caixa.append(criarElemento("p", c.motivoRecusa, "mensagem-entrega"));
  }
  if (caixa.children.length) info.push(caixa);

  if (papel === "artista" && c.status === "EM_ANDAMENTO") {
    const enviar = criarElemento("button", c.motivoRecusa ? "Enviar nova versão" : "Concluir e enviar arte", "escuro");
    enviar.addEventListener("click", depois(() => pfEnviarArte(c)));
    botoes.push(enviar);
  }
  if (papel === "cliente" && c.status === "ENTREGUE") {
    const avaliar = criarElemento("button", "Avaliar entrega", "escuro");
    avaliar.addEventListener("click", depois(() => pfAvaliarEntrega(c)));
    botoes.push(avaliar);
  }
  return { info, botoes };
}

function pfListaComissoes(lista, tipo, recarregar) {
  const grade = criarElemento("section", "", "cartoes");
  if (!lista.length) {
    grade.textContent = tipo === "pegas" ? "Você ainda não pegou nenhuma comissão." : "Você ainda não fez nenhum pedido.";
  }

  // roda a ação e mostra o erro, se tiver
  const agir = (acao) => () => acao().then(recarregar).catch((e) => mostrarMensagem(e.message));

  for (const c of lista) {
    const item = criarElemento("div", "", "comissao-pf s-" + tipoComissaoPf[c.status]);
    const cabeca = criarElemento("div", "", "cabeca");
    cabeca.append(criarElemento("h4", c.titulo), criarElemento("span", formatarPreco(c.orcamento), "valor"));

    const textoStatus = c.status === "CANCELADA" && tipo === "pegas" ? "Cancelada pelo cliente" : nomesComissaoPf[c.status];
    item.append(cabeca, pfEstado(textoStatus, tipoComissaoPf[c.status]), criarElemento("p", c.descricao, "desc"));
    if (c.referencias?.length) {
      item.append(criarElemento("small", "Referências", "rotulo"), pfReferencias(c.referencias, tipo === "pedidas" && (c.status === "ABERTA" || c.status === "EM_ANDAMENTO")
        ? (ref) => pfRemoverReferencia(c.id, ref).then((feito) => feito && recarregar()).catch((e) => mostrarMensagem(e.message))
        : null));
    }

    const entrega = pfBlocoEntrega(c, tipo === "pegas" ? "artista" : "cliente", recarregar);
    item.append(...entrega.info);

    const acoes = criarElemento("div", "", "acoes");
    acoes.append(...entrega.botoes);
    if (tipo === "pegas") {
      // o artista vê quem pediu
      item.append(pfPessoa("Cliente", c.cliente, false, c.status !== "CANCELADA"));
    } else {
      // o cliente vê qual artista pegou
      if (c.artista) {
        const papel = c.status === "CANCELADA" ? "Artista que tinha pego" : "Artista";
        item.append(pfPessoa(papel, c.artista, true, c.status !== "CANCELADA"));
      } else if (c.status === "ABERTA") {
        item.append(criarElemento("p", "Aguardando um artista pegar.", "nota"));
      }

      if (c.status === "ABERTA" || c.status === "EM_ANDAMENTO") {
        const cancelar = criarElemento("button", "Cancelar");
        cancelar.addEventListener("click", agir(() => pfCancelarComissao(c.id)));
        acoes.append(cancelar);
      }
    }
    if (acoes.children.length) item.append(acoes);
    grade.append(item);
  }
  return grade;
}

// quantas comissões ainda estão valendo (abertas ou em andamento)
function pfAtivas(pegas, pedidas) {
  return [...pegas, ...pedidas].filter((c) => c.status === "ABERTA" || c.status === "EM_ANDAMENTO" || c.status === "ENTREGUE").length;
}

// atualiza só o número da seção, sem desenhar a lista
async function pfContarComissoes() {
  const resposta = await fetch(API + "/pf/comissoes/minhas", { headers: autenticacaoPf() });
  if (!resposta.ok) return;
  const { pegas, pedidas } = await resposta.json();
  pfContar("comissoes", pfAtivas(pegas, pedidas));
}
