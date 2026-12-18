const usuario = exigirLogin();

async function chamar(caminho, metodo = "GET", corpo) {
  // FormData (com imagens) é enviado sem Content-Type: o navegador define sozinho
  const comArquivos = corpo instanceof FormData;
  const resposta = await fetch(API + caminho, {
    method: metodo,
    headers: { ...(comArquivos ? {} : { "Content-Type": "application/json" }), Authorization: "Bearer " + pegarToken() },
    body: comArquivos ? corpo : corpo && JSON.stringify(corpo),
  });
  if (resposta.status === 401) return sair();
  const dados = await resposta.json();
  if (!resposta.ok) throw new Error(dados.erro);
  return dados;
}

function botaoAcao(texto, acao) {
  const botao = criarElemento("button", texto, texto === "Pegar comissão" ? "escuro" : "");
  botao.addEventListener("click", () => acao().catch((e) => mostrarMensagem(e.message)));
  return botao;
}

const MAX_REFERENCIAS = 5;
const MAX_MB = 20;

async function carregar() {
  const comissoes = (await chamar("/comissoes")).filter((c) => c.status !== "CANCELADA");
  const lista = document.getElementById("comissoes");
  lista.textContent = comissoes.length ? "" : "Nenhum pedido ainda.";
  document.getElementById("total-comissoes").textContent = comissoes.length ? `(${comissoes.length})` : "";

  for (const c of comissoes) {
    const tipo = tipoComissaoPf[c.status];
    const item = criarElemento("div", "", "comissao-pf s-" + tipo);

    const cabeca = criarElemento("div", "", "cabeca");
    cabeca.append(criarElemento("h4", c.titulo), criarElemento("span", formatarPreco(c.orcamento), "valor"));
    item.append(cabeca, pfEstado(nomesComissaoPf[c.status], tipo), criarElemento("p", c.descricao, "desc"));

    if (c.referencias?.length) {
      const podeRemover = c.clienteId === usuario.id && c.status !== "CONCLUIDA";
      item.append(
        criarElemento("small", "Referências", "rotulo"),
        pfReferencias(c.referencias, podeRemover
          ? (ref) => pfRemoverReferencia(c.id, ref).then((feito) => feito && carregar()).catch((e) => mostrarMensagem(e.message))
          : null)
      );
    }

    // contato da outra pessoa (só aparece para quem faz parte da comissão)
    const outro = c.clienteId === usuario.id ? c.artista : c.artistaId === usuario.id ? c.cliente : null;
    if (outro) item.append(pfPessoa(c.clienteId === usuario.id ? "Artista" : "Cliente", outro, false, true));
    else item.append(criarElemento("p", `Pedido por ${c.cliente.nome}`, "nota"));

    // entrega: artista envia o desenho, cliente avalia
    const papel = c.artistaId === usuario.id ? "artista" : c.clienteId === usuario.id ? "cliente" : null;
    const entrega = pfBlocoEntrega(c, papel, carregar);
    item.append(...entrega.info);

    const agir = (acao) => async () => {
      await chamar(`/comissoes/${c.id}/${acao}`, "POST");
      await carregar();
    };
    const acoes = criarElemento("div", "", "acoes");
    if (c.status === "ABERTA" && c.clienteId !== usuario.id) {
      const pegar = usuario.tipo === "ARTISTA" ? agir("pegar") : avisarSoArtista;
      acoes.append(botaoAcao("Pegar comissão", pegar));
    }
    acoes.append(...entrega.botoes);
    // pasta pf: quem fez o pedido pode cancelar
    if (c.clienteId === usuario.id && (c.status === "ABERTA" || c.status === "EM_ANDAMENTO")) {
      acoes.append(botaoAcao("Cancelar pedido", async () => {
        if (await pfCancelarComissao(c.id)) await carregar();
      }));
    }
    if (acoes.children.length) item.append(acoes);
    lista.append(item);
  }
}

async function avisarSoArtista() {
  const ok = await perguntar({
    titulo: "Só para artistas",
    texto: "Para pegar uma comissão, torne-se um artista ativando o Modo artista no seu perfil.",
    confirmar: "Ir para meu perfil",
  });
  if (ok !== null) window.location.href = "perfil.html";
}

if (usuario) {
  document.getElementById("btn-painel").addEventListener("click", irParaPainel);

  // referências escolhidas: ficam numa lista própria para dar para tirar uma antes de publicar
  let escolhidas = [];
  const campoRef = document.getElementById("com-referencias");
  const previa = document.getElementById("previa-referencias");
  const mensagemRef = document.getElementById("msg-comissao");

  function mostrarPrevia() {
    previa.textContent = "";
    escolhidas.forEach((arquivo, i) => {
      const cartao = criarElemento("div", "", "referencia");
      const img = criarElemento("img");
      img.src = URL.createObjectURL(arquivo);
      img.alt = arquivo.name;
      img.addEventListener("load", () => URL.revokeObjectURL(img.src));
      const remover = criarElemento("button", "×", "perigo");
      remover.type = "button";
      remover.title = "Remover imagem";
      remover.setAttribute("aria-label", "Remover " + arquivo.name);
      remover.addEventListener("click", () => {
        escolhidas.splice(i, 1);
        mensagemRef.textContent = "";
        mostrarPrevia();
      });
      const botoes = criarElemento("div", "", "ref-botoes");
      botoes.append(remover);
      cartao.append(img, botoes);
      previa.append(cartao);
    });
  }

  campoRef.addEventListener("change", () => {
    mensagemRef.textContent = "";
    const novas = [...campoRef.files];
    campoRef.value = ""; // a lista fica em "escolhidas"
    if (escolhidas.length + novas.length > MAX_REFERENCIAS) {
      mensagemRef.textContent = `Envie no máximo ${MAX_REFERENCIAS} imagens de referência`;
      return;
    }
    if (novas.some((a) => a.size > MAX_MB * 1024 * 1024)) {
      mensagemRef.textContent = `Cada imagem pode ter no máximo ${MAX_MB} MB`;
      return;
    }
    escolhidas.push(...novas);
    mostrarPrevia();
  });

  document.getElementById("form-comissao").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const mensagem = document.getElementById("msg-comissao");
    try {
      const dados = new FormData();
      dados.append("titulo", document.getElementById("com-titulo").value);
      dados.append("descricao", document.getElementById("com-descricao").value);
      dados.append("orcamento", document.getElementById("com-orcamento").value);
      for (const arquivo of escolhidas) dados.append("referencias", arquivo);
      await chamar("/comissoes", "POST", dados);
      evento.target.reset();
      escolhidas = [];
      mostrarPrevia();
      mensagem.textContent = "";
      await carregar();
    } catch (e) {
      mensagem.textContent = e.message;
    }
  });
  carregar();
}
