// ===== PROTEGER A PÁGINA (só artista entra) =====
const usuario = exigirLogin("ARTISTA");

// ===== ELEMENTOS DA PÁGINA =====
const portfolio = document.getElementById("portfolio");
const formObra = document.getElementById("form-obra");
const mensagem = document.getElementById("msg-obra");

// cabeçalho que a API precisa para saber quem está logado
function cabecalhoAuth() {
  return {
    "Content-Type": "application/json",
    Authorization: "Bearer " + pegarToken(),
  };
}


// =====================================================
// MOSTRAR O PORTFÓLIO
// =====================================================

async function carregarPortfolio() {
  const resposta = await fetch(API + "/obras/minhas", {
    headers: cabecalhoAuth(),
  });

  // token vencido: volta para o início
  if (resposta.status === 401) {
    sair();
    return;
  }

  const obras = await resposta.json();
  const vendidas = document.getElementById("vendidas");
  portfolio.innerHTML = "";
  vendidas.innerHTML = "";
  let total = 0;

  for (const obra of obras) {
    // vendida: vai para a outra área, sem apagar nem alterar
    if (obra.pedidos.length > 0) {
      const { comprador } = obra.pedidos[0];
      const cartao = criarCartao({ ...obra, preco: obra.pedidos[0].preco, vendida: true });
      cartao.querySelector(".info").appendChild(
        criarElemento("p", `Comprada por ${comprador.nome} (${comprador.email})`)
      );
      pfDadosVenda(cartao, obra); // pasta pf
      vendidas.appendChild(cartao);
      total++;
      continue;
    }

    const cartao = criarCartao(obra, apagarObra);
    const botao = criarElemento("button", "Alterar preço");
    botao.addEventListener("click", (evento) => {
      evento.stopPropagation(); // não abre os detalhes
      alterarPreco(obra);
    });
    cartao.querySelector(".info").appendChild(botao);
    pfBotaoEtapas(cartao, obra); // pasta pf
    portfolio.appendChild(cartao);
  }

  document.getElementById("titulo-vendidas").textContent = `Obras vendidas (${total})`;
  if (!portfolio.children.length) portfolio.textContent = "Nenhuma obra à venda.";
  if (!total) vendidas.textContent = "Nenhuma venda ainda.";
}


// =====================================================
// POSTAR UMA OBRA
// =====================================================

formObra.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  mensagem.textContent = "";

  // FormData envia os textos e o arquivo juntos
  const dados = new FormData();
  dados.append("titulo", document.getElementById("obra-titulo").value);
  dados.append("categoria", document.getElementById("obra-categoria").value);

  // campos opcionais (só manda se preencheu)
  const descricao = document.getElementById("obra-descricao").value;
  const preco = document.getElementById("obra-preco").value;
  const imagem = document.getElementById("obra-imagem").files[0];

  if (descricao !== "") dados.append("descricao", descricao);
  if (preco !== "") dados.append("preco", preco);
  if (imagem) dados.append("imagem", imagem);

  const resposta = await fetch(API + "/obras", {
    method: "POST",
    // sem Content-Type: o navegador define sozinho para arquivos
    headers: { Authorization: "Bearer " + pegarToken() },
    body: dados,
  });
  const resultado = await resposta.json();

  if (!resposta.ok) {
    mensagem.textContent = resultado.erro;
    return;
  }

  formObra.reset();
  carregarPortfolio();
});


// =====================================================
// APAGAR UMA OBRA
// =====================================================

async function apagarObra(id) {
  const resposta1 = await perguntar({
    titulo: "Apagar esta arte?",
    texto: "Ela sai do seu portfólio e não dá para desfazer.",
    confirmar: "Apagar",
    perigo: true,
  });
  if (resposta1 === null) return;

  const resposta = await fetch(API + "/obras/" + id, {
    method: "DELETE",
    headers: cabecalhoAuth(),
  });
  if (!resposta.ok) await mostrarMensagem((await resposta.json()).erro);
  carregarPortfolio();
}


// =====================================================
// INICIAR A PÁGINA
// =====================================================

if (usuario) {
  document.getElementById("btn-perfil").addEventListener("click", () => {
   window.location.href = "perfil.html";
  });

  document.getElementById("nome-usuario").textContent = "Olá, " + usuario.nome;
  document.getElementById("btn-sair").addEventListener("click", sair);
  document.getElementById("btn-inicio").addEventListener("click", () => {
    
   window.location.href = "index.html";
    
  });
  carregarPortfolio();
}


// ===== ALTERAR PREÇO =====
async function alterarPreco(obra) {
  const texto = await perguntar({
    titulo: "Alterar preço",
    texto: "Novo preço em R$. Deixe vazio para ficar sem preço.",
    valor: obra.preco === null ? "" : obra.preco.toFixed(2).replace(".", ","),
    confirmar: "Salvar preço",
  });
  if (texto === null) return; // cancelou

  // aceita 1500, 1500,50 ou 1.500,50
  const limpo = texto.trim();
  const numero = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const preco = limpo === "" ? null : Number(numero);
  if (Number.isNaN(preco)) return mostrarMensagem("Preço inválido");

  const resposta = await fetch(API + "/obras/" + obra.id + "/preco", {
    method: "PATCH",
    headers: cabecalhoAuth(),
    body: JSON.stringify({ preco }),
  });
  if (!resposta.ok) await mostrarMensagem((await resposta.json()).erro);
  carregarPortfolio();
}

if (usuario) carregarCompras();
