/**
 * Modo demonstração: sobe tudo de uma vez, sem Docker.
 *   - banco PostgreSQL embutido (PGlite), gravado em backend/.demo/
 *   - broker MQTT embutido
 *   - ESP32 simulado (o portão abre em 4 s e fecha sozinho 10 s depois)
 *   - API e app no mesmo endereço
 *   - pagamentos simulados (nenhum dinheiro de verdade)
 *
 * Na raiz do repositório:  npm run demo            (mantém os dados)
 *                          npm run demo -- --zerar (começa do zero)
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net, { type AddressInfo } from 'node:net';
import os from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Aedes } from 'aedes';
import { criarApp } from '../src/app.js';
import { gerarHashSenha } from '../src/auth/senha.js';
import type { Config } from '../src/config.js';
import { garantirPortao } from '../src/db/migrar.js';
import { criarDbPglite } from '../src/db/pglite.js';
import { conectarPonte } from '../src/portao/ponte-mqtt.js';
import { Esp32Simulado } from '../src/simulador/esp32-simulado.js';
import { criarUsuario } from '../src/usuarios/usuarios.js';

const { values } = parseArgs({
  options: {
    zerar: { type: 'boolean', default: false },
    porta: { type: 'string', default: process.env.PORT ?? '3000' },
    vagas: { type: 'string', default: process.env.VAGAS_TOTAL ?? '30' },
  },
});

const raizBackend = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pastaDados = resolve(raizBackend, '.demo');
const pastaApp = resolve(raizBackend, '..', 'app', 'dist');

if (values.zerar && existsSync(pastaDados)) rmSync(pastaDados, { recursive: true, force: true });
mkdirSync(pastaDados, { recursive: true });

// Segredo dos tokens guardado na pasta da demo: o login continua válido entre reinícios.
const arquivoSegredo = resolve(pastaDados, 'segredo.txt');
if (!existsSync(arquivoSegredo)) writeFileSync(arquivoSegredo, randomBytes(32).toString('hex'));
const segredo = readFileSync(arquivoSegredo, 'utf8').trim();

/** Tenta a porta preferida; se estiver ocupada, usa uma livre. */
function escutar(servidor: net.Server, preferida: number): Promise<number> {
  return new Promise((ok, erro) => {
    servidor.once('error', (e: NodeJS.ErrnoException) => {
      if (e.code !== 'EADDRINUSE') return erro(e);
      servidor.listen(0, '127.0.0.1', () => ok((servidor.address() as AddressInfo).port));
    });
    servidor.listen(preferida, '127.0.0.1', () => ok((servidor.address() as AddressInfo).port));
  });
}

const broker = await Aedes.createBroker();
const servidorMqtt = net.createServer(broker.handle);
const portaMqtt = await escutar(servidorMqtt, 18830);
const urlMqtt = `mqtt://127.0.0.1:${portaMqtt}`;

const config: Config = {
  porta: Number(values.porta),
  host: '0.0.0.0',
  databaseUrl: 'pglite',
  mqtt: { url: urlMqtt },
  jwtSegredo: segredo,
  tokenAcessoMin: 60,
  refreshDias: 30,
  portao: { id: 'principal', nome: 'Portão principal', vagas: Number(values.vagas) },
  comandoValidadeMs: 5000,
  comandoMargemMs: 1000,
  comandoIntervaloMinMs: 2000,
  corsOrigens: ['http://localhost:5173'],
  pagamentoProvedor: 'demo',
  pastaApp: existsSync(resolve(pastaApp, 'index.html')) ? pastaApp : undefined,
  modoDemo: true,
};

const db = await criarDbPglite(resolve(pastaDados, 'banco'));
await garantirPortao(db, config.portao);

const CONTAS = [
  { nome: 'Operador AV', email: 'operador@demo.test', papel: 'admin' as const, cpf: null, celular: null },
  { nome: 'Cliente Demonstração', email: 'cliente@demo.test', papel: 'cliente' as const, cpf: '52998224725', celular: '41999990000' },
];
const SENHA_DEMO = 'demo1234';
for (const conta of CONTAS) {
  const [existe] = await db.query('SELECT 1 FROM usuarios WHERE email = $1', [conta.email]);
  if (!existe) await criarUsuario(db, { ...conta, senhaHash: await gerarHashSenha(SENHA_DEMO) });
}

const { app, servico } = await criarApp({ config, db, logger: 'error' });
const ponte = conectarPonte(config.mqtt, servico, { info() {}, warn() {}, error: (o, m) => console.error(m ?? o) });
servico.usarPonte(ponte);
await ponte.pronta();

const hora = () => new Date().toLocaleTimeString('pt-BR');
const portao = new Esp32Simulado({
  url: urlMqtt,
  portaoId: config.portao.id,
  tempoCursoMs: 4000,
  fecharSozinhoMs: 10_000,
  registrar: (linha) => console.log(`  ${hora()}  [portão] ${linha}`),
});
await portao.iniciar();

try {
  await app.listen({ port: config.porta, host: config.host });
} catch (erro) {
  if ((erro as NodeJS.ErrnoException).code === 'EADDRINUSE') {
    console.error(`\nA porta ${config.porta} já está em uso. Feche o outro programa ou use: npm run demo -- --porta 3001\n`);
    process.exit(1);
  }
  throw erro;
}

const enderecosRede = Object.values(os.networkInterfaces())
  .flat()
  .filter((i): i is os.NetworkInterfaceInfo => Boolean(i && i.family === 'IPv4' && !i.internal))
  .map((i) => `http://${i.address}:${config.porta}`);

const linha = '─'.repeat(64);
console.log(`
${linha}
  AV Estacionamento · modo demonstração
${linha}
  No computador:       http://localhost:${config.porta}
  No celular (Wi-Fi):  ${enderecosRede.join('\n                       ') || '(sem rede local)'}
  Painel do operador:  http://localhost:${config.porta}/painel

  Cliente:   cliente@demo.test  / ${SENHA_DEMO}
  Operador:  operador@demo.test / ${SENHA_DEMO}

  Vagas: ${config.portao.vagas} · Pagamentos SIMULADOS (nenhum dinheiro de verdade)
  ${config.pastaApp ? '' : 'ATENÇÃO: app não compilado. Rode "npm run demo" na raiz do repositório.\n  '}Ctrl+C encerra. Para começar do zero: npm run demo -- --zerar
${linha}
`);

let encerrando = false;
async function encerrar() {
  if (encerrando) return;
  encerrando = true;
  console.log('\nEncerrando a demonstração…');
  await portao.parar().catch(() => {});
  await app.close();
  await ponte.fechar();
  await new Promise<void>((ok) => broker.close(() => ok()));
  servidorMqtt.close();
  await db.fechar();
  process.exit(0);
}
process.on('SIGINT', () => void encerrar());
process.on('SIGTERM', () => void encerrar());
