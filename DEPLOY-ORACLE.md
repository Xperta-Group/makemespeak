# Pôr a MakeMeSpeak online (Oracle Cloud, grátis)

O servidor corre o mesmo que o `docker compose` local: PostgreSQL, API com o motor híbrido
(Azure + wav2vec2) e a app, com HTTPS automático (Caddy). A avaliação da pronúncia fica igual.

| Ficheiro | Para quê |
|---|---|
| `docker-compose.prod.yml` | Os serviços no servidor (a base de dados não fica exposta à internet) |
| `.env.prod.example` | Modelo do `.env` do servidor |
| `deploy/Caddyfile` | HTTPS para o endereço da app |
| `deploy/update.sh` | Atualizar a app com o que está na `main` |
| `deploy/backup.sh` | Cópia diária da base de dados |

O modelo wav2vec2 (~1,2 GB) é descarregado no build e fica **dentro da imagem**: a API não
depende do Hugging Face para arrancar, e o modelo é pré-aquecido logo no arranque.

---

## 1. Criar a conta Oracle Cloud

1. Em oracle.com/cloud/free, **Start for free**. A Oracle pede um cartão só para verificar a
   identidade; ficando nos recursos *Always Free* não se paga nada.
2. **Home Region:** escolham uma região na Europa (ex.: *Germany Central (Frankfurt)* ou
   *Spain Central (Madrid)*). **Não dá para mudar depois**, e as instâncias grátis só podem
   ser criadas nesta região.

## 2. Criar o servidor

1. Menu → **Compute → Instances → Create instance**.
2. **Image:** *Canonical Ubuntu 24.04*.
3. **Shape:** *Ampere* → `VM.Standard.A1.Flex`, com **2 OCPUs e 12 GB** de memória
   (o máximo grátis). Confirmem que aparece a etiqueta *Always Free-eligible*.
4. **Networking:** deixem criar a rede (VCN) e marquem **Assign a public IPv4 address**.
5. **SSH keys:** *Generate a key pair for me* → **Save private key** (guardem o ficheiro `.key`;
   sem ele não se entra no servidor).
6. **Create.** Se aparecer *Out of capacity*, tentem outro *Availability domain* ou mais tarde:
   é comum e costuma resolver-se em horas.
7. Anotem o **Public IP address** da instância.

## 3. Abrir as portas 80 e 443

São precisos **dois passos** (é o erro mais comum na Oracle):

1. **Na consola:** na instância, clicar na **Subnet** → **Security Lists** → *Default Security
   List* → **Add Ingress Rules**: Source `0.0.0.0/0`, TCP, *Destination Port Range* `80,443`.
2. **No próprio servidor** (depois de entrar no passo 5):
   ```bash
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
   sudo netfilter-persistent save
   ```

## 4. Endereço da app

Escolham uma das opções e apontem-na para o IP público:

- **Grátis:** em duckdns.org, entrar com a conta GitHub, criar um subdomínio (ex.:
  `makemespeak`) e pôr o IP no campo *current ip*. O endereço fica `makemespeak.duckdns.org`.
- **Domínio próprio** (ex.: `.pt`): criar um registo `A` com o IP.

## 5. Entrar no servidor e instalar o Docker

No Mac, na pasta onde está a chave:

```bash
chmod 600 ssh-key-*.key
ssh -i ssh-key-*.key ubuntu@IP_PUBLICO
```

Já no servidor:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit
```

Voltem a entrar (`ssh ...`) para o grupo `docker` ficar ativo. Façam agora o passo 3.2 (iptables).

## 6. Trazer o código (repositório privado)

O servidor só precisa de **ler** o repositório. Criem uma *deploy key*:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/github -N ""
printf 'Host github.com\n  IdentityFile ~/.ssh/github\n' >> ~/.ssh/config
cat ~/.ssh/github.pub
```

No GitHub: repositório `Xperta-Group/makemespeak` → **Settings → Deploy keys → Add deploy key**,
colar a chave e **não** marcar *Allow write access*. Depois, no servidor:

```bash
git clone git@github.com:Xperta-Group/makemespeak.git
cd makemespeak
```

## 7. Configurar

```bash
cp .env.prod.example .env
openssl rand -hex 24   # → POSTGRES_PASSWORD
openssl rand -hex 32   # → JWT_SECRET
nano .env
```

Preencher `DOMAIN`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `ADMIN_PASSWORD` e `AZURE_SPEECH_KEY`.
Gravar com **Ctrl+O**, Enter, e sair com **Ctrl+X**.

## 8. Arrancar

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

O 1.º build demora (descarrega o PyTorch e o modelo, ~15–30 min). Para acompanhar a API:

```bash
docker compose -f docker-compose.prod.yml logs -f api
```

Quando aparecer **`wav2vec2 pronto`**, o motor híbrido está a funcionar (Ctrl+C sai dos logs).
Abram `https://DOMAIN` no computador e no telemóvel, entrem com a conta de administrador e
façam uma gravação numa lição da Unidade 1 e numa de palavras.

## 9. Cópias da base de dados

```bash
crontab -e
```

Acrescentar no fim:

```
30 3 * * * /home/ubuntu/makemespeak/deploy/backup.sh >> /home/ubuntu/makemespeak/backups/backup.log 2>&1
```

As cópias ficam em `backups/` no servidor. De vez em quando, tragam-nas para fora (se o
servidor se perder, perdem-se com ele). No Mac:

```bash
scp -i ssh-key-*.key 'ubuntu@IP_PUBLICO:makemespeak/backups/*.sql.gz' .
```

Para **repor** uma cópia: `gunzip -c ficheiro.sql.gz | docker compose -f docker-compose.prod.yml exec -T db psql -U makemespeak makemespeak`

---

## No dia a dia

| Para… | No servidor, dentro de `makemespeak/` |
|---|---|
| Publicar o que está na `main` | `./deploy/update.sh` |
| Ver erros da API | `docker compose -f docker-compose.prod.yml logs --tail 100 api` |
| Ver se está tudo a correr | `docker compose -f docker-compose.prod.yml ps` |
| Reiniciar a API | `docker compose -f docker-compose.prod.yml restart api` |
| Mudar uma variável | `nano .env` e depois `docker compose -f docker-compose.prod.yml up -d` |

Os contentores voltam a arrancar sozinhos se o servidor reiniciar.

## Cuidados

- **Instâncias paradas:** a Oracle pode recuperar instâncias *Always Free* que considere
  inativas durante 7 dias. Com o modelo carregado em memória é pouco provável, mas mantenham as
  cópias da base de dados fora do servidor.
- **Sem garantias:** o plano grátis não tem SLA. Antes de uma apresentação, abram a app e
  façam uma gravação.
- **Chave do Azure:** fica só no `.env` do servidor, que não vai para o Git.
