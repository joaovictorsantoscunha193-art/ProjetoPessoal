// ===== PROTEGER A PÁGINA (artista e cliente podem entrar) =====
const usuario = exigirLogin();

// ===== ELEMENTOS DA PÁGINA =====
const formPerfil = document.getElementById("form-perfil");
const mensagem = document.getElementById("msg-perfil");
const fotoPreview = document.getElementById("foto-preview");

// cabeçalho que a API precisa para saber quem está logado
function cabecalhoAuth() {
  return {
    Authorization: "Bearer " + pegarToken(),
  };
}

// mostra a foto de perfil (se tiver link)
function mostrarFoto(link) {
  if (link) {
    fotoPreview.src = link;
    fotoPreview.classList.remove("escondido");
  } else {
    fotoPreview.classList.add("escondido");
  }
}


// =====================================================
// CARREGAR OS DADOS DO PERFIL
// =====================================================

async function carregarPerfil() {
  const resposta = await fetch(API + "/auth/perfil", {
    headers: cabecalhoAuth(),
  });

  // token vencido: volta para o início
  if (resposta.status === 401) {
    sair();
    return;
  }

  const dados = await resposta.json();

  const area = document.getElementById("contadores");
  area.innerHTML = "";
  const { postagens, vendas, concluidas, compras } = dados.contadores;
  for (const [numero, rotulo] of [[postagens, "Postagens"], [vendas, "Vendas"], [compras, "Compras"], [concluidas, "Comissões concluídas"]]) {
    const caixa = criarElemento("div");
    caixa.append(criarElemento("strong", String(numero)), criarElemento("span", rotulo));
    area.append(caixa);
  }

  document.getElementById("perfil-email").value = dados.email;
  document.getElementById("perfil-nome").value = dados.nome;
  document.getElementById("perfil-apelido").value = dados.apelido || "";
  document.getElementById("perfil-bio").value = dados.bio || "";
  document.getElementById("perfil-artista").checked = dados.tipo === "ARTISTA";
  mostrarFoto(dados.avatarUrl);
}


// =====================================================
// SALVAR O PERFIL
// =====================================================

formPerfil.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  mensagem.className = "mensagem";
  mensagem.textContent = "";

  const marcouArtista = document.getElementById("perfil-artista").checked;

  const dados = new FormData();
  dados.append("nome", document.getElementById("perfil-nome").value);
  dados.append("apelido", document.getElementById("perfil-apelido").value);
  dados.append("bio", document.getElementById("perfil-bio").value);
  dados.append("tipo", marcouArtista ? "ARTISTA" : "CLIENTE");

  const foto = document.getElementById("perfil-foto").files[0];
  if (foto) dados.append("avatar", foto);

  const tipoAntes = usuario.tipo;

  const resposta = await fetch(API + "/auth/perfil", {
    method: "PUT",
    headers: cabecalhoAuth(),
    body: dados,
  });
  const resultado = await resposta.json();

  if (!resposta.ok) {
    mensagem.textContent = resultado.erro;
    return;
  }

  // guarda o token novo e os dados novos
  localStorage.setItem("token", resultado.token);
  localStorage.setItem("usuario", JSON.stringify(resultado.usuario));
  if (foto) mostrarFoto(URL.createObjectURL(foto));

  mensagem.className = "mensagem ok";

  if (resultado.usuario.tipo !== tipoAntes) {
    // mudou de tipo: leva para o painel novo
    mensagem.textContent = "Perfil salvo! Indo para o seu novo painel...";
    setTimeout(irParaPainel, 1500);
  } else {
    mensagem.textContent = "Perfil salvo!";
  }
});


// =====================================================
// INICIAR A PÁGINA
// =====================================================

if (usuario) {
  document.getElementById("btn-sair").addEventListener("click", sair);
  document.getElementById("btn-painel").addEventListener("click", irParaPainel);
  carregarPerfil();
  document.getElementById("btn-excluir").addEventListener("click", excluirConta);
}

async function excluirConta() {
  const aviso = document.getElementById("msg-excluir");
  const senha = document.getElementById("excluir-senha").value;
  if (!senha) return (aviso.textContent = "Digite sua senha");
  const ok = await perguntar({
    titulo: "Excluir sua conta?",
    texto: "Todos os seus dados serão apagados para sempre.",
    confirmar: "Excluir conta",
    perigo: true,
  });
  if (ok === null) return;

  const resposta = await fetch(API + "/auth/perfil", {
    method: "DELETE",
    headers: { ...cabecalhoAuth(), "Content-Type": "application/json" },
    body: JSON.stringify({ senha }),
  });
  if (!resposta.ok) return (aviso.textContent = (await resposta.json()).erro);

  await mostrarMensagem("Conta excluída.", "Pronto");
  sair();
}