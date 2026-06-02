// Configuração do Firebase (já inicializado no HTML)
let usuarioAtual = null;
let carrinho = [];

// Carregar produtos do Firestore
async function carregarProdutos() {
    const loading = document.getElementById('loading');
    const grid = document.getElementById('produtos-grid');
    
    try {
        const querySnapshot = await getDocs(collection(db, "produtos"));
        const produtos = [];
        querySnapshot.forEach((doc) => {
            produtos.push({ id: doc.id, ...doc.data() });
        });
        
        if (loading) loading.style.display = 'none';
        if (grid) renderizarProdutos(produtos);
        
        // Ouvir mudanças em tempo real
        onSnapshot(collection(db, "produtos"), (snapshot) => {
            const produtosAtualizados = [];
            snapshot.forEach((doc) => {
                produtosAtualizados.push({ id: doc.id, ...doc.data() });
            });
            renderizarProdutos(produtosAtualizados);
        });
    } catch (error) {
        console.error("Erro ao carregar produtos:", error);
        if (loading) loading.innerHTML = 'Erro ao carregar produtos. Tente novamente.';
    }
}

// Renderizar produtos
function renderizarProdutos(produtos) {
    const grid = document.getElementById('produtos-grid');
    if (!grid) return;
    
    const filtroAtual = document.querySelector('.filtro-btn.active')?.dataset.categoria || 'todos';
    const produtosFiltrados = filtroAtual === 'todos' 
        ? produtos 
        : produtos.filter(p => p.categoria === filtroAtual);
    
    if (produtosFiltrados.length === 0) {
        grid.innerHTML = '<p style="text-align:center">Nenhum produto encontrado.</p>';
        return;
    }
    
    grid.innerHTML = produtosFiltrados.map(produto => `
        <div class="produto-card">
            <div class="produto-img">${produto.imagem || '👕'}</div>
            <div class="produto-info">
                <h3 class="produto-nome">${produto.nome}</h3>
                <p class="produto-descricao">${produto.descricao || ''}</p>
                <p class="produto-preco">R$ ${produto.preco.toFixed(2)}</p>
                <select id="tamanho-${produto.id}" class="tamanho-select">
                    ${produto.tamanhos.map(t => `<option value="${t}">Tamanho ${t}</option>`).join('')}
                </select>
                <button class="btn-comprar" onclick="adicionarAoCarrinho('${produto.id}', '${produto.nome}', ${produto.preco})">
                    Adicionar ao Carrinho
                </button>
            </div>
        </div>
    `).join('');
}

// Adicionar ao carrinho (salva no Firestore)
async function adicionarAoCarrinho(idProduto, nomeProduto, preco) {
    if (!usuarioAtual) {
        alert('Faça login para adicionar produtos ao carrinho!');
        abrirModalLogin();
        return;
    }
    
    const tamanhoSelect = document.getElementById(`tamanho-${idProduto}`);
    const tamanho = tamanhoSelect ? tamanhoSelect.value : 'M';
    
    try {
        // Verificar se o produto já está no carrinho do usuário
        const q = query(
            collection(db, "carrinhos"),
            where("usuarioId", "==", usuarioAtual.uid),
            where("produtoId", "==", idProduto),
            where("tamanho", "==", tamanho)
        );
        
        const querySnapshot = await getDocs(q);
        
        if (!querySnapshot.empty) {
            // Atualizar quantidade
            const carrinhoDoc = querySnapshot.docs[0];
            const quantidadeAtual = carrinhoDoc.data().quantidade;
            await updateDoc(doc(db, "carrinhos", carrinhoDoc.id), {
                quantidade: quantidadeAtual + 1
            });
        } else {
            // Adicionar novo item
            await addDoc(collection(db, "carrinhos"), {
                usuarioId: usuarioAtual.uid,
                produtoId: idProduto,
                nomeProduto: nomeProduto,
                preco: preco,
                tamanho: tamanho,
                quantidade: 1,
                dataAdicionado: new Date()
            });
        }
        
        alert(`${nomeProduto} (${tamanho}) adicionado ao carrinho!`);
        carregarCarrinho();
    } catch (error) {
        console.error("Erro ao adicionar ao carrinho:", error);
        alert("Erro ao adicionar produto. Tente novamente.");
    }
}

// Carregar carrinho do Firestore
async function carregarCarrinho() {
    if (!usuarioAtual) {
        carrinho = [];
        atualizarCarrinhoCount();
        return;
    }
    
    try {
        const q = query(collection(db, "carrinhos"), where("usuarioId", "==", usuarioAtual.uid));
        const querySnapshot = await getDocs(q);
        
        carrinho = [];
        querySnapshot.forEach((doc) => {
            carrinho.push({ id: doc.id, ...doc.data() });
        });
        
        atualizarCarrinhoCount();
        
        // Ouvir mudanças em tempo real
        onSnapshot(q, (snapshot) => {
            carrinho = [];
            snapshot.forEach((doc) => {
                carrinho.push({ id: doc.id, ...doc.data() });
            });
            atualizarCarrinhoCount();
            if (document.getElementById('carrinho-modal').style.display === 'block') {
                abrirCarrinho(); // Atualizar modal se estiver aberto
            }
        });
    } catch (error) {
        console.error("Erro ao carregar carrinho:", error);
    }
}

// Atualizar contador
function atualizarCarrinhoCount() {
    const countSpan = document.getElementById('carrinho-count');
    if (countSpan) {
        const totalItens = carrinho.reduce((total, item) => total + item.quantidade, 0);
        countSpan.textContent = totalItens;
    }
}

// Abrir modal do carrinho
async function abrirCarrinho() {
    const modal = document.getElementById('carrinho-modal');
    const itensDiv = document.getElementById('carrinho-itens');
    const totalSpan = document.getElementById('carrinho-total');
    
    if (!modal || !itensDiv) return;
    
    if (carrinho.length === 0) {
        itensDiv.innerHTML = '<p>Seu carrinho está vazio</p>';
        totalSpan.textContent = '0.00';
    } else {
        itensDiv.innerHTML = carrinho.map(item => `
            <div class="carrinho-item">
                <div>
                    <strong>${item.nomeProduto}</strong><br>
                    Tamanho: ${item.tamanho}<br>
                    Quantidade: ${item.quantidade}
                </div>
                <div>
                    R$ ${(item.preco * item.quantidade).toFixed(2)}
                    <button onclick="removerDoCarrinho('${item.id}')" class="btn-remover">Remover</button>
                </div>
            </div>
        `).join('');
        
        const total = carrinho.reduce((sum, item) => sum + (item.preco * item.quantidade), 0);
        totalSpan.textContent = total.toFixed(2);
    }
    
    modal.style.display = 'block';
}

// Remover do carrinho
async function removerDoCarrinho(carrinhoId) {
    try {
        await deleteDoc(doc(db, "carrinhos", carrinhoId));
        alert("Item removido do carrinho!");
        carregarCarrinho();
    } catch (error) {
        console.error("Erro ao remover item:", error);
        alert("Erro ao remover item.");
    }
}

// Finalizar compra
async function finalizarCompra() {
    if (carrinho.length === 0) {
        alert('Seu carrinho está vazio!');
        return;
    }
    
    try {
        const total = carrinho.reduce((sum, item) => sum + (item.preco * item.quantidade), 0);
        
        // Salvar pedido no Firestore
        await addDoc(collection(db, "pedidos"), {
            usuarioId: usuarioAtual.uid,
            usuarioEmail: usuarioAtual.email,
            itens: carrinho,
            total: total,
            status: "pendente",
            dataPedido: new Date()
        });
        
        // Limpar carrinho
        for (const item of carrinho) {
            await deleteDoc(doc(db, "carrinhos", item.id));
        }
        
        alert(`Pedido finalizado! Total: R$ ${total.toFixed(2)}\nObrigado pela compra!`);
        fecharCarrinho();
        carregarCarrinho();
    } catch (error) {
        console.error("Erro ao finalizar compra:", error);
        alert("Erro ao processar pedido.");
    }
}

// Autenticação
async function fazerLogin(email, senha) {
    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, senha);
        usuarioAtual = userCredential.user;
        alert(`Bem-vindo, ${usuarioAtual.email}!`);
        fecharModalLogin();
        atualizarInterfaceUsuario();
        carregarCarrinho();
    } catch (error) {
        alert("Erro no login: " + error.message);
    }
}

async function fazerCadastro(nome, email, senha) {
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, senha);
        usuarioAtual = userCredential.user;
        
        // Salvar nome do usuário no Firestore
        await addDoc(collection(db, "usuarios"), {
            uid: usuarioAtual.uid,
            nome: nome,
            email: email,
            dataCadastro: new Date()
        });
        
        alert(`Cadastro realizado! Bem-vindo, ${nome}!`);
        fecharModalLogin();
        atualizarInterfaceUsuario();
        carregarCarrinho();
    } catch (error) {
        alert("Erro no cadastro: " + error.message);
    }
}

function fazerLogout() {
    signOut(auth).then(() => {
        usuarioAtual = null;
        carrinho = [];
        atualizarInterfaceUsuario();
        atualizarCarrinhoCount();
        alert("Você saiu da sua conta.");
    }).catch((error) => {
        console.error("Erro ao sair:", error);
    });
}

function atualizarInterfaceUsuario() {
    const btnLogin = document.getElementById('btn-login');
    if (usuarioAtual) {
        btnLogin.innerHTML = `👤 ${usuarioAtual.email.split('@')[0]} | Sair`;
        btnLogin.onclick = fazerLogout;
    } else {
        btnLogin.innerHTML = 'Entrar';
        btnLogin.onclick = abrirModalLogin;
    }
}

// Controle de modais
function abrirModalLogin() {
    document.getElementById('login-modal').style.display = 'block';
}

function fecharModalLogin() {
    document.getElementById('login-modal').style.display = 'none';
}

function fecharCarrinho() {
    document.getElementById('carrinho-modal').style.display = 'none';
}

function trocarTab(tab) {
    const loginTab = document.getElementById('tab-login');
    const cadastroTab = document.getElementById('tab-cadastro');
    const btns = document.querySelectorAll('.tab-btn');
    
    btns.forEach(btn => btn.classList.remove('active'));
    
    if (tab === 'login') {
        loginTab.classList.add('active');
        cadastroTab.classList.remove('active');
        btns[0].classList.add('active');
    } else {
        loginTab.classList.remove('active');
        cadastroTab.classList.add('active');
        btns[1].classList.add('active');
    }
}

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
    // Carregar produtos
    carregarProdutos();
    
    // Verificar usuário logado
    onAuthStateChanged(auth, (user) => {
        usuarioAtual = user;
        atualizarInterfaceUsuario();
        if (user) {
            carregarCarrinho();
        }
    });
    
    // Filtros
    const filtrosBtns = document.querySelectorAll('.filtro-btn');
    filtrosBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filtrosBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            carregarProdutos(); // Recarregar com filtro
        });
    });
    
    // Formulário de contato (salvar no Firestore)
    const formContato = document.getElementById('form-contato');
    if (formContato) {
        formContato.addEventListener('submit', async (e) => {
            e.preventDefault();
            const nome = document.getElementById('contato-nome').value;
            const email = document.getElementById('contato-email').value;
            const mensagem = document.getElementById('contato-mensagem').value;
            
            try {
                await addDoc(collection(db, "contatos"), {
                    nome: nome,
                    email: email,
                    mensagem: mensagem,
                    data: new Date()
                });
                alert('Mensagem enviada! Entraremos em contato em breve.');
                formContato.reset();
            } catch (error) {
                alert('Erro ao enviar mensagem. Tente novamente.');
            }
        });
    }
    
    // Login form
    const formLogin = document.getElementById('form-login');
    if (formLogin) {
        formLogin.addEventListener('submit', (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value;
            const senha = document.getElementById('login-senha').value;
            fazerLogin(email, senha);
        });
    }
    
    // Cadastro form
    const formCadastro = document.getElementById('form-cadastro');
    if (formCadastro) {
        formCadastro.addEventListener('submit', (e) => {
            e.preventDefault();
            const nome = document.getElementById('cadastro-nome').value;
            const email = document.getElementById('cadastro-email').value;
            const senha = document.getElementById('cadastro-senha').value;
            if (senha.length < 6) {
                alert('A senha deve ter no mínimo 6 caracteres');
                return;
            }
            fazerCadastro(nome, email, senha);
        });
    }
    
    // Fechar modais ao clicar fora
    window.onclick = (event) => {
        const loginModal = document.getElementById('login-modal');
        const carrinhoModal = document.getElementById('carrinho-modal');
        if (event.target === loginModal) fecharModalLogin();
        if (event.target === carrinhoModal) fecharCarrinho();
    };
});