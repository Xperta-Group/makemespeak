# MakeMeSpeak

App de treino de pronúncia em português, ao estilo do Duolingo, com o Alfabeto Fonético Internacional (IPA).

| Parte | Tecnologia | Pasta |
|---|---|---|
| Frontend | Angular 20 + TypeScript | `frontend/` |
| API | Python + FastAPI + SQLAlchemy | `backend/` |
| Base de dados | SQLite em desenvolvimento, PostgreSQL em produção | `backend/makemespeak.db` / `docker-compose.yml` |
| Avaliação da pronúncia | wav2vec 2.0 (reconhecimento de fonemas em IPA) | `backend/app/services/assessment.py` |

## Como funciona

- **Percurso comum a todos** (ata 3), em 4 unidades: **Alfabeto fonético → Sons difíceis → Palavras → Frases**.
  - Cada unidade tem várias lições e termina com um **teste geral** (80% para passar).
  - As lições desbloqueiam por ordem; pode-se avançar com qualquer nota (ata 2).
  - Quem passa no teste logo à partida **salta a unidade** (ata 3).
- **Unidade 1:** cada som novo aparece primeiro num cartão com o símbolo, a palavra-exemplo, a explicação e o **diagrama da boca**, e depois pratica-se.
- **Exercício:** toca-se em gravar, diz-se a palavra e toca-se em parar (sem limite de tempo).
  - O áudio é convertido no dispositivo para WAV a 16 kHz, avaliado no servidor e **descartado**: nunca é guardado (SRS).
  - O resultado mostra som a som o que era esperado e o que foi dito, com dicas e o diagrama da boca do som errado.
  - Se algo falhar (ruído, sem voz, microfone), o ecrã diz a causa e como resolver (ata 4).
- **Tutor** (modo da app — ata 4): partilha o seu código, aprova os pedidos dos alunos, vê o progresso deles, atribui exercícios específicos (ata 2) e pode desbloquear a unidade seguinte (ata 2).
- **Administrador:** mantém o catálogo (texto, IPA, tipo, lição, dificuldade — SRS FR-14).
- **Diagramas da boca:** gerados a partir dos traços fonéticos de cada som (`frontend/src/app/core/phonetics.ts`). A galeria completa está em `/dev/bocas`.

## Pré-requisitos

- Node.js 20 ou superior
- Python 3.11 ou superior
- (Opcional) Docker Desktop, só se quiserem usar PostgreSQL

## Como correr (Windows, no terminal do VS Code)

**1. API** (num terminal)

```
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
pip install -r requirements-engine.txt
copy .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0
```

- O `requirements-engine.txt` instala o motor de avaliação (PyTorch + transformers, ~1 GB).
- Na **primeira avaliação**, o modelo (~1,2 GB) é descarregado automaticamente. Essa avaliação demora alguns minutos; as seguintes demoram 1–2 segundos.
- Sem o motor instalado, a app funciona toda, mas ao gravar aparece "O avaliador de pronúncia não está a funcionar".
- A base de dados (`makemespeak.db`) e o percurso são criados sozinhos no primeiro arranque.
- Documentação da API: http://localhost:8000/docs

**2. Frontend** (noutro terminal)

```
cd frontend
npm install
npm start
```

A app abre em http://localhost:4200.

**Conta de administrador:** `admin@makemespeak.pt` / `admin123`. Mudem-na no `.env` antes de mostrar a app a alguém.

**Testes da API:** na pasta `backend`, `python -m pytest`.

## Experimentar no telemóvel

1. Corre o frontend com `npm start -- --host 0.0.0.0`.
2. No telemóvel, ligado ao mesmo Wi-Fi, abre `http://<IP do PC>:4200`.

Os navegadores só deixam usar o microfone em `https` ou em `localhost`. Por isso, pela rede local o telemóvel mostra tudo, mas não grava. Para gravar no telemóvel é preciso pôr a app online com https; tratamos disso quando chegarmos à instalação.

## Decisões das reuniões aplicadas

- Tudo em português europeu (ata 1, SRS FR-21).
- Tema escuro por omissão (ata 4).
- Aprendiz e tutor são modos da conta, não uma escolha no registo (ata 4).
- Barra de navegação com 5 itens, um deles o IPA (ata 4).
- Ecrã de erro com causa e solução (ata 4).
- Gravação sem limite de 10 s (pedido do grupo, 17/11/2026 — **falta registar com o cliente**, porque o SRS FR-03 ainda diz 10 s).

## Alterações ao modelo de dados (MakeMeSpeak_CD.cdm)

Estão todas marcadas com `AJUSTE` em `backend/app/models.py`. As principais são:

- novas tabelas `unit`, `lesson`, `learner_lesson_progress` e `assignment`;
- em `user`: `is_admin`, `active_mode`, `theme` e `display_name`, em vez de `role`.

Convém atualizar o `.cdm` para ficar igual.

## Créditos das imagens da boca

As formas da língua e do céu da boca na vista lateral foram tiradas dos desenhos
"Midsagittal articulations" de Richard Wright e Dan McCloy (Universidade de Washington),
publicados em domínio público (CC0): https://github.com/drammock/phonetics-teaching-assets
(os mesmos usados na Wikipédia, "IPA … Sagittal Section.svg"). Os contornos foram convertidos
com `tools/extract_tongue.py` para `frontend/src/app/shared/tongue-shapes.ts`.

## Experimentar no telemóvel (mesma rede Wi-Fi)

O telemóvel só deixa usar o microfone em páginas `https`, por isso há um comando próprio:

```
cd makemespeak-app\backend
.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```
```
cd makemespeak-app\frontend
npm run telemovel
```

No telemóvel abre `https://IP-DO-PC:4200` (o IP vê-se com `ipconfig`, "Endereço IPv4" do Wi-Fi)
e aceita o aviso de certificado (é um certificado de teste feito pelo próprio PC).
A app fala com a API através do próprio `ng serve` (`frontend/proxy.conf.json`), por isso só a porta 4200 tem de estar aberta.
