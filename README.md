# MakeMeSpeak

App de treino de pronúncia em **português europeu**, ao estilo do Duolingo, que usa o Alfabeto Fonético Internacional (IPA).
O aprendiz ouve a pronúncia certa, grava-se a dizer o som, a palavra ou a frase, e a app diz-lhe, som a som, o que correu bem e o que tem de melhorar.

## Índice

- [Tecnologias](#tecnologias)
- [Como funciona](#como-funciona)
- [Avaliação da pronúncia](#avaliação-da-pronúncia)
- [Arranque rápido (Docker)](#arranque-rápido-docker)
- [Desenvolvimento](#desenvolvimento)
- [Experimentar no telemóvel](#experimentar-no-telemóvel)
- [Configuração (`backend/.env`)](#configuração-backendenv)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Estado atual e trabalho por fazer](#estado-atual-e-trabalho-por-fazer)
- [Decisões das reuniões](#decisões-das-reuniões)
- [Alterações ao modelo de dados](#alterações-ao-modelo-de-dados)
- [Créditos](#créditos)

## Tecnologias

| Parte | Tecnologia | Onde |
|---|---|---|
| Frontend | Angular 20 + TypeScript (PWA) | `frontend/` |
| API | Python + FastAPI + SQLAlchemy | `backend/` |
| Base de dados | PostgreSQL 16 (no Docker); SQLite nos testes | `docker-compose.yml` |
| Avaliação da pronúncia | Azure Speech + wav2vec 2.0 local (motor híbrido) | `backend/app/services/assessment.py` |
| Voz de referência | Azure Speech, voz `pt-PT-RaquelNeural` (edge-tts sem chave) | `backend/app/routers/tts.py` |
| Instalação | Docker Compose: PostgreSQL + API + nginx a servir a app | `docker-compose.yml` |

## Como funciona

### Percurso do aprendiz

O percurso é igual para todos (ata 3) e tem 4 unidades: **Vogais → Consoantes → Palavras → Frases**.

- Cada unidade tem várias lições e termina com um **teste geral**.
- Uma lição ou teste só fica feito com **80% ou mais** (`PASS_MARK` em `backend/app/services/course.py`); a lição seguinte desbloqueia quando a anterior fica feita.
- O teste geral está sempre disponível: quem passa logo à partida **salta a unidade** (ata 3).
- O tutor também pode desbloquear a unidade seguinte (ata 2).
- Na **Unidade 1**, cada som novo aparece primeiro num cartão com o símbolo, a explicação e o **diagrama da boca**. A voz diz **só o som**, sem palavra-exemplo (precisa do Azure; com o edge-tts ouve-se o texto).

### Exercício

1. Toca-se em gravar, diz-se o som, a palavra ou a frase e toca-se em parar.
2. A gravação para sozinha no limite do SRS (FR-03): 2 s para um som; 1 s por letra numa palavra ou frase (mínimo 2 s, máximo 10 s).
3. O áudio é convertido no dispositivo para WAV mono a 16 kHz, avaliado e **descartado**: nunca é guardado em disco nem na base de dados (SRS).
4. O resultado mostra:
   - um **nível**: Perfeito! (≥ 90%), Bom (≥ 75%), Suficiente (≥ 55%) ou Mau;
   - a nota de cada som e, quando o wav2vec2 está disponível, **o som que a app ouviu** (ex.: esperado /ʃ/, ouvi /s/);
   - dicas e o diagrama da boca dos sons errados (no máximo 2).
5. Se algo falhar (ruído, sem voz, microfone), o ecrã diz a causa e como resolver (ata 4).
6. Nos sons que a app ainda não avalia com fiabilidade, o aprendiz é avisado e pode **avançar sem que isso prejudique a nota final**.

### Contas e modos

- **Aprendiz e tutor são modos da mesma conta** (ata 4), trocados no Perfil.
- **Tutor:** partilha o seu código, aprova os pedidos dos alunos, vê o progresso deles, atribui exercícios específicos (ata 2) e pode desbloquear a unidade seguinte. Um aprendiz pode ter vários tutores (FR-25).
- **Administrador:** mantém o catálogo (texto, IPA, tipo, lição, dificuldade — FR-14; frases com no máximo 12 palavras — FR-23) e pode **praticar qualquer exercício** em `/admin/praticar`, sem passar pelo percurso.
- Terminar sessão pede confirmação.

### Diagramas da boca

São gerados a partir dos traços fonéticos de cada som (`frontend/src/app/core/phonetics.ts` e `frontend/src/app/shared/mouth.ts`). A galeria completa está em `/dev/bocas`.

## Avaliação da pronúncia

O motor escolhe-se com `ASSESSMENT_ENGINE` no `.env`:

| Motor | O que faz |
|---|---|
| `azure` (por omissão) | **Híbrido.** Palavras e frases vão para o Azure Speech, que dá uma nota 0–100 a cada som (certo a partir de `AZURE_MATCH_THRESHOLD`, 60 por omissão). Os sons isolados das Unidades 1 e 2 usam o método que os testes mostraram ser fiável para cada um (`SOUND_CHECKS` em `course.py`): o wav2vec2, o Azure com outro texto ou, onde nenhum é fiável, uma avaliação **aproximada** que mostra a nota mas não impede de avançar. Se o wav2vec2 estiver instalado, também é usado para mostrar o som ouvido. |
| `wav2vec2` | Só o modelo local: não tem custos e não envia áudio para fora, mas é pesado e falha algumas vogais e nasais. |

Porquê o híbrido: em pt-PT o Azure dá notas, mas não diz que som foi dito, e com letras soltas (ê, ẽ, ũ…) a nota é quase aleatória. O wav2vec2 distingue bem as consoantes e o i/u/o, mas junta é/ê/â/ẽ num só "e".

**Sobre o wav2vec2:**

- No Docker já vem instalado (`WITH_WAV2VEC2: "true"` no `docker-compose.yml`). No 1.º arranque descarrega o modelo (~1,2 GB), que fica no volume `apidata`.
- Fora do Docker: `pip install -r requirements-engine.txt`. Sem isto, os sons isolados ficam só com o Azure.

## Arranque rápido (Docker)

**Pré-requisitos:** Docker Desktop e uma chave do **Azure Speech** (no portal do Azure, cria um recurso "Speech" e copia a chave e a região em "Keys and Endpoint"; o escalão gratuito F0 chega para testar).

```bash
cp backend/.env.example backend/.env     # Windows: copy backend\.env.example backend\.env
# preencher AZURE_SPEECH_KEY e AZURE_SPEECH_REGION; mudar JWT_SECRET e ADMIN_PASSWORD
docker compose up -d --build
```

- App: http://localhost:8080 (o nginx serve o Angular e passa `/api` para a API).
- API e documentação: http://localhost:8000/docs.
- Na primeira vez, as tabelas e o percurso são criados sozinhos.
- Conta de administrador: `admin@makemespeak.pt` / `admin123` (ou o que estiver no `.env`).
- Depois de mudar código: `docker compose up -d --build` outra vez.
- Parar: `docker compose down` (os dados ficam no volume `pgdata`). Apagar tudo e começar do zero: `docker compose down -v`.

Sem chave do Azure, a app abre, mas ao gravar aparece "O avaliador de pronúncia não está a funcionar", e a voz de referência passa a usar o edge-tts, que só serve para desenvolver.

## Desenvolvimento

Com recarregamento automático: o Docker só corre a base de dados e a API e o frontend correm no computador.

**Pré-requisitos extra:** Node.js 20+ e Python 3.11+.

```bash
docker compose up -d db
```

**API** (num terminal):

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
pip install -r requirements-engine.txt   # opcional: wav2vec2 (pesado)
uvicorn app.main:app --reload --host 0.0.0.0
```

**Frontend** (noutro terminal):

```bash
cd frontend
npm install
npm start
```

A app abre em http://localhost:4200. No Windows, o `iniciar.bat` faz tudo isto de uma vez (base de dados, API e frontend) e abre o navegador.

**Testes da API:**

```bash
cd backend
pip install pytest
python -m pytest
```

Os testes usam um SQLite temporário e motores falsos, por isso não precisam do Docker nem do Azure.

## Experimentar no telemóvel

O telemóvel só deixa usar o microfone em páginas `https`, por isso há um comando próprio para o frontend:

```bash
# terminal 1: a API, como em "Desenvolvimento"
# terminal 2:
cd frontend
npm run telemovel        # ng serve --host 0.0.0.0 --ssl
```

1. Com o telemóvel no mesmo Wi-Fi, abre `https://<IP do PC>:4200`. O IP vê-se com `ipconfig` no Windows ("Endereço IPv4" do Wi-Fi) ou `ipconfig getifaddr en0` no macOS.
2. Aceita o aviso de certificado (é um certificado de teste feito pelo próprio PC).

A app fala com a API através do próprio `ng serve` (`frontend/proxy.conf.json`), por isso só a porta 4200 tem de estar aberta.

## Configuração (`backend/.env`)

Copia-se de `backend/.env.example`. O `.env` não vai para o Git; o Docker Compose também o lê.

| Variável | Para que serve |
|---|---|
| `DATABASE_URL` | Ligação à base de dados (no Docker é substituída pelo contentor `db`; sem Docker também aceita SQLite) |
| `JWT_SECRET` | Segredo das sessões. **Mudar** antes de pôr a app online |
| `CORS_ORIGINS` | Origens autorizadas a chamar a API |
| `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | Chave e região do Azure Speech |
| `AZURE_SPEECH_LANGUAGE`, `AZURE_SPEECH_VOICE` | Língua (`pt-PT`) e voz de referência |
| `AZURE_MATCH_THRESHOLD` | Nota mínima (0–100) para um som contar como certo |
| `ASSESSMENT_ENGINE` | `azure` (híbrido) ou `wav2vec2` |
| `WAV2VEC2_MODEL` | Modelo do Hugging Face usado pelo wav2vec2 |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Conta de administrador criada no arranque, se ainda não existir |

## Estrutura do projeto

```
backend/
  app/
    main.py              arranque da API
    models.py            modelo de dados (ajustes marcados com AJUSTE)
    seed.py              cria o percurso e a conta de administrador
    routers/             auth, learning, tutor, admin, tts
    services/
      assessment.py      motores de avaliação (Azure, wav2vec2, híbrido)
      course.py          conteúdo do percurso, PASS_MARK e SOUND_CHECKS
      progress.py        regras de desbloqueio das lições e unidades
      phonetics.py       comparação som a som
      rules.py           regras do SRS (tempo de gravação, n.º de palavras)
  tests/                 testes com pytest
frontend/
  src/app/
    core/                API, autenticação, gravação, voz, fonética
    pages/               um ficheiro por ecrã (rotas em app.routes.ts)
    shared/              exercício, diagrama da boca, componentes comuns
  public/sons/LEIA-ME.txt  como gravar os sons isolados
tools/extract_tongue.py  converte os desenhos da boca (ver Créditos)
iniciar.bat              arranque rápido em Windows
```

## Estado atual e trabalho por fazer

- [ ] Um aprendiz só poder passar a tutor em casos específicos (hoje pode trocar quando quiser).
- [ ] Avaliação fiável das vogais fechadas e de algumas nasais (hoje são avaliações aproximadas).
- [ ] Rever a parte do tutor de ponta a ponta.
- [ ] Gravações dos sons isolados em `frontend/public/sons/` (ver `LEIA-ME.txt`).
- [ ] Atualizar o `.cdm` com as alterações ao modelo de dados (ver abaixo).

## Decisões das reuniões

- Tudo em português europeu (ata 1, SRS FR-21).
- Tema escuro por omissão (ata 4).
- Aprendiz e tutor são modos da conta, não uma escolha no registo (ata 4).
- Barra de navegação com 5 itens, um deles o IPA (ata 4).
- Ecrã de erro com causa e solução (ata 4).
- Nota mínima de 80% em lições, testes e exercícios do tutor.
- A gravação mantém o limite de 10 s do SRS (FR-03).

## Alterações ao modelo de dados

Em relação ao `MakeMeSpeak_CD.cdm`. Estão todas marcadas com `AJUSTE` em `backend/app/models.py`; as principais são:

- novas tabelas `unit`, `lesson`, `learner_lesson_progress` e `assignment`;
- em `user`: `is_admin`, `active_mode`, `theme` e `display_name`, em vez de `role`.

## Créditos

As formas da língua e do céu da boca na vista lateral foram tiradas dos desenhos
"Midsagittal articulations" de Richard Wright e Dan McCloy (Universidade de Washington),
publicados em domínio público (CC0): https://github.com/drammock/phonetics-teaching-assets
(os mesmos usados na Wikipédia, "IPA … Sagittal Section.svg"). Os contornos foram convertidos
com `tools/extract_tongue.py` para `frontend/src/app/shared/tongue-shapes.ts`.
