# GeraSX — HWID Key Generator

## Como rodar no Railway

### 1. Faça upload no GitHub
```
git init
git add .
git commit -m "primeiro commit"
git remote add origin SEU_REPO
git push -u origin main
```

### 2. Deploy no Railway
1. Acesse railway.app → New Project → Deploy from GitHub
2. Selecione o repositório
3. Vá em **Variables** e adicione:

| Variável | Valor |
|---|---|
| `ADMIN_PASSWORD` | sua senha admin (ex: minhasenha123) |
| `SESSION_SECRET` | qualquer string aleatória (ex: abc123xyz) |
| `PORT` | 3000 (railway define automaticamente) |

4. Railway vai buildar e rodar automaticamente.

---

## URLs do sistema

| Página | URL |
|---|---|
| Site principal | `https://seusite.railway.app/` |
| Painel admin | `https://seusite.railway.app/thisispanelADM` |

---

## Como usar como admin

1. Acesse `/thisispanelADM`
2. Digite a senha definida em `ADMIN_PASSWORD`
3. Para dar plano a um usuário:
   - Vá em **Usuários**
   - Escolha o plano no dropdown ao lado do usuário
   - Clique em **Atribuir**
4. Para criar/editar planos:
   - Vá em **Planos**
   - Clique em **+ Novo Plano** ou **Editar**

---

## Fluxo de venda

1. Cliente entra no site e cria conta
2. Vê a mensagem pedindo para comprar no Discord
3. Compra no Discord com você
4. Você acessa o painel admin e atribui o plano manualmente
5. Cliente volta no site e já pode gerar a key

---

## Dados

Os dados ficam salvos em `data/db.json` dentro do servidor.
> ⚠️ No Railway com deploy normal, os dados resetam a cada redeploy.
> Para persistência permanente, use Railway Volume ou mude para um banco como SQLite/Postgres.
