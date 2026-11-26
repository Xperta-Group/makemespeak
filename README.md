# MakeMeSpeak

App de treino de pronúncia em português, ao estilo do Duolingo, com o Alfabeto Fonético Internacional (IPA).

| Parte | Tecnologia | Pasta |
|---|---|---|
| Frontend | Angular 20 + TypeScript | `frontend/` |
| API | Python + FastAPI + SQLAlchemy | `backend/` |
| Base de dados | PostgreSQL 16 (no Docker) | `docker-compose.yml` |
| Avaliação da pronúncia | Azure Speech (avaliação de pronúncia), ou wav2vec 2.0 local como alternativa | `backend/app/services/assessment.py` |
| Voz de referência | Azure Speech, voz `pt-PT-RaquelNeural` | `backend/app/routers/tts.py` |
| Instalação | Docker Compose: PostgreSQL + API + nginx a servir a app | `docker-compose.yml` |

## Como funciona

- **Percurso comum a todos** (ata 3), em 4 unidades: **Alfabeto fonético → Sons difíceis → Palavras → Frases**.
  - Cada unidade tem várias lições e termina com um **teste geral** (80% para passar).
  - As lições desbloqueiam por ordem; pode-se avançar com qualquer nota (ata 2).
  - Quem passa no teste logo à partida **salta a unidade** (ata 3).
- **Unidade 1:** cada som novo aparece primeiro num cartão com o símbolo, a palavra-exemplo, a explicação e o **diagrama da boca**, e depois pratica-se.
- **Exercício:** toca-se em gravar, diz-se a palavra e toca-se em parar. A gravação para sozinha no limite do SRS (FR-03): 2 s para um som, 1 s por letra numa palavra ou frase (mínimo 2 s, máximo 10 s).
  - O áudio é convertido no dispositivo para WAV a 16 kHz, enviado ao Azure Speech para ser avaliado e **descartado**: nunca é guardado (SRS).
  - O resultado mostra som a som a nota que o Azure deu (um som conta como certo a partir de 60%, `AZURE_MATCH_THRESHOLD`), com dicas e o diagrama da boca do som errado.
  - Com o motor wav2vec2, em vez da nota, aparece o som que foi dito (ex.: esperado /ʃ/, disseste /s/). Em português de Portugal, o Azure não diz que som ouviu.
  - Se algo falhar (ruído, sem voz, microfone), o ecrã diz a causa e como resolver (ata 4).
- **Tutor** (modo da app — ata 4): um aprendiz pode ter vários tutores (FR-25). O tutor partilha o seu código, aprova os pedidos dos alunos, vê o progresso deles, atribui exercícios específicos (ata 2) e pode desbloquear a unidade seguinte (ata 2).
- **Administrador:** mantém o catálogo (texto, IPA, tipo, lição, dificuldade — SRS FR-14). As frases têm no máximo 12 palavras (FR-23).
- **Diagramas da boca:** gerados a partir dos traços fonéticos de cada som (`frontend/src/app/core/phonetics.ts`). A galeria completa está em `/dev/bocas`.

## Pré-requisitos

- Docker Desktop
- Uma chave do **Azure Speech**: no portal do Azure, cria um recurso "Speech" e copia a chave e a região em "Keys and Endpoint". O escalão gratuito (F0) chega para testar.
- Só para programar fora do Docker: Node.js 20+ e Python 3.11+

## Configuração

```
copy backend\.env.example backend\.env
```

No `backend/.env`, preencham `AZURE_SPEECH_KEY` e `AZURE_SPEECH_REGION` e mudem `JWT_SECRET` e `ADMIN_PASSWORD`.
O `.env` não vai para o Git.

- Sem chave do Azure, a app funciona, mas ao gravar aparece "O avaliador de pronúncia não está a funcionar". A voz de referência passa a usar o edge-tts, que só serve para desenvolver.
- Para usar o motor local em vez do Azure: `ASSESSMENT_ENGINE=wav2vec2` (ver mais abaixo).

## Como correr com Docker (app completa)

```
docker compose up -d --build
```

- A app abre em http://localhost:8080 (o nginx serve o Angular e passa `/api` para a API).
- A API e a documentação também ficam em http://localhost:8000/docs.
- Na primeira vez, as tabelas e o percurso são criados sozinhos no PostgreSQL.
- Para parar: `docker compose down`. Os dados ficam guardados no volume `pgdata`. Para apagar tudo e começar do zero: `docker compose down -v`.
- Depois de mudar código: `docker compose up -d --build` outra vez.

**Conta de administrador:** `admin@makemespeak.pt` / `admin123` (ou o que estiver no `.env`).

## Como correr para programar (com recarregamento automático)

Aqui o Docker só corre a base de dados, e a API e o frontend correm no computador:

```
docker compose up -d db
```

**API** (num terminal)

```
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0
```

**Frontend** (noutro terminal)

```
cd frontend
npm install
npm start
```

A app abre em http://localhost:4200. O `iniciar.bat` arranca estes dois de uma vez.

**Testes da API:** na pasta `backend`, `pip install pytest` e depois `python -m pytest`. Os testes usam um SQLite temporário e um motor falso, por isso não precisam do Docker nem do Azure.

## Motor local wav2vec2 (alternativa ao Azure)

Não tem custos, não envia áudio para fora e diz que som foi dito, mas é pesado:

- Sem Docker: `pip install -r requirements-engine.txt` e `ASSESSMENT_ENGINE=wav2vec2` no `.env`.
- Com Docker: `ASSESSMENT_ENGINE=wav2vec2` no `.env` e `docker compose build --build-arg WITH_WAV2VEC2=true api`.
- Na primeira avaliação descarrega o modelo (~1,2 GB), o que demora alguns minutos. No Docker, o modelo fica guardado no volume `apidata`.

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
