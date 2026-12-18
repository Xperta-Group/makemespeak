# Pôr a MakeMeSpeak online (Vercel + Supabase)

Ficam dois projetos no Vercel, ligados ao mesmo repositório:

| Projeto Vercel | Root Directory | O que é |
|---|---|---|
| `makemespeak` | `frontend` | App Angular. Reencaminha `/api/...` para o backend (ver `frontend/vercel.json`). |
| `makemespeak-api` | `backend` | API FastAPI (`backend/index.py`), na região de Dublin (`dub1`), junto do Supabase. |

A base de dados fica no Supabase e a avaliação de pronúncia continua no Azure Speech.
Localmente nada muda: `docker compose up` e `uvicorn app.main:app` funcionam como antes.

## Antes de começar

- **Repositório:** no plano grátis (Hobby), o Vercel não publica repositórios **privados** de
  organizações do GitHub. Ou o repositório da XpertaGrp passa a público, ou um de nós faz
  um fork para a conta pessoal e liga o Vercel a esse fork.
- **Quem publica:** no Hobby, só os commits do dono da conta Vercel geram deploy. Essa pessoa
  faz os merges para a `main`.

## 1. Base de dados (Supabase)

1. Em supabase.com, **New project**, região **West EU (Ireland)**. Guardem a password.
2. No projeto, botão **Connect** → **Transaction pooler** (porta **6543**). Copiem o endereço.
3. Ajustem-no para o formato que a API usa:
   - trocar `postgresql://` por `postgresql+psycopg://`
   - pôr a password no lugar de `[YOUR-PASSWORD]`
   - acrescentar `?sslmode=require` no fim

   Fica assim:
   `postgresql+psycopg://postgres.<ref>:<password>@aws-0-<regiao>.pooler.supabase.com:6543/postgres?sslmode=require`

As tabelas, o percurso e a conta de administrador são criados sozinhos no primeiro pedido à API.

## 2. Backend (Vercel)

1. Em vercel.com, **Add New → Project**, importar o repositório.
2. **Project Name:** `makemespeak-api`. **Root Directory:** `backend`. O Vercel deteta o FastAPI.
3. Em **Environment Variables**, pôr:

   | Nome | Valor |
   |---|---|
   | `DATABASE_URL` | o endereço do passo 1 |
   | `JWT_SECRET` | texto longo e aleatório: `python3 -c "import secrets; print(secrets.token_urlsafe(48))"` |
   | `ADMIN_EMAIL` | email da conta de administrador |
   | `ADMIN_PASSWORD` | password forte (a API recusa arrancar com `admin123`) |
   | `AZURE_SPEECH_KEY` | chave do recurso Speech |
   | `AZURE_SPEECH_REGION` | `westeurope` |
   | `ASSESSMENT_ENGINE` | `azure` |

4. **Deploy**. No fim, abram `https://<endereço-do-backend>/api/health`: tem de aparecer `{"status":"ok"}`.
   Se der erro, vejam em **Logs** no projeto.

## 3. Frontend (Vercel)

1. Em `frontend/vercel.json`, troquem `ENDERECO-DO-BACKEND.vercel.app` pelo endereço do backend
   (o que aparece em **Domains** no projeto `makemespeak-api`). Façam commit e push.
2. **Add New → Project**, o mesmo repositório. **Project Name:** `makemespeak`.
   **Root Directory:** `frontend`. O Vercel deteta o Angular.
3. **Deploy**. Abram o endereço no computador e no telemóvel, entrem e façam uma gravação.

Como o frontend reencaminha `/api` para o backend, a app e a API ficam no mesmo endereço
para o browser: não é preciso configurar CORS.

## No dia a dia

- **Push para a `main`:** os dois projetos voltam a publicar sozinhos.
- **Outros ramos / pull requests:** cada um tem um endereço de pré-visualização.
- **Mudar uma variável (ex.: chave do Azure):** Settings → Environment Variables e depois
  **Redeploy**, senão a alteração não entra.
- **Erros da API:** projeto `makemespeak-api` → **Logs**.

## Limitações conhecidas

- **Sem wav2vec2 online.** O motor local (torch + modelo de ~1,2 GB) não cabe numa função do
  Vercel. Os sons isolados das Unidades 1 e 2 passam a ser avaliados só pelo Azure, que os avalia
  pior, e deixa de aparecer o som que a app ouviu. Localmente com Docker continua tudo igual.
- **Supabase grátis pausa** o projeto depois de uma semana com pouca atividade. Antes de uma
  apresentação, abram a app uns dias antes ou confirmem no painel do Supabase.
- **Primeiro pedido mais lento:** quando a API esteve parada, o primeiro pedido demora alguns
  segundos a mais.
- **Cache do áudio de referência** fica em `/tmp` e perde-se quando a instância desliga; o áudio
  volta a ser pedido ao Azure quando for preciso.
