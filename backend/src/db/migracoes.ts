/**
 * Migrações em ordem. Nunca altere uma migração já aplicada:
 * crie uma nova no fim da lista.
 */
export const migracoes: { id: string; sql: string }[] = [
  {
    id: '001_inicial',
    sql: /* sql */ `
      CREATE TABLE usuarios (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        nome text NOT NULL,
        email text NOT NULL UNIQUE,
        celular text,
        cpf char(11) UNIQUE,
        senha_hash text NOT NULL,
        papel text NOT NULL DEFAULT 'cliente'
          CHECK (papel IN ('cliente', 'operador', 'admin')),
        ativo boolean NOT NULL DEFAULT true,
        criado_em timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE tokens_renovacao (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
        token_hash text NOT NULL UNIQUE,
        expira_em timestamptz NOT NULL,
        revogado_em timestamptz,
        criado_em timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX tokens_renovacao_usuario ON tokens_renovacao (usuario_id);

      CREATE TABLE portoes (
        id text PRIMARY KEY,
        nome text NOT NULL,
        capacidade_vagas integer,
        estado_atual text NOT NULL DEFAULT 'INDEFINIDO'
          CHECK (estado_atual IN ('ABERTO', 'FECHADO', 'PARCIAL', 'INDEFINIDO')),
        online boolean NOT NULL DEFAULT false,
        ultimo_contato_em timestamptz
      );

      CREATE TABLE comandos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        portao_id text NOT NULL REFERENCES portoes (id),
        usuario_id uuid REFERENCES usuarios (id),
        acao text NOT NULL CHECK (acao IN ('ABRIR', 'FECHAR')),
        motivo text NOT NULL CHECK (motivo IN ('ENTRADA', 'SAIDA', 'MANUAL')),
        origem text NOT NULL CHECK (origem IN ('APP', 'PAINEL', 'SISTEMA')),
        status text NOT NULL CHECK (status IN
          ('PENDENTE', 'EXECUTADO', 'EXPIRADO', 'RECUSADO', 'SEM_RESPOSTA', 'FALHOU')),
        validade_ms integer NOT NULL,
        enviado_em timestamptz NOT NULL DEFAULT now(),
        executado_em timestamptz,
        movimentou_em timestamptz,
        estado_antes text,
        estado_depois text,
        erro text
      );
      CREATE INDEX comandos_enviado ON comandos (enviado_em DESC);
      CREATE INDEX comandos_usuario ON comandos (usuario_id, enviado_em DESC);

      CREATE TABLE eventos_portao (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        portao_id text NOT NULL REFERENCES portoes (id),
        tipo text NOT NULL CHECK (tipo IN
          ('ABERTO', 'FECHADO', 'PARCIAL', 'INDEFINIDO', 'ONLINE', 'OFFLINE')),
        ocorrido_em timestamptz NOT NULL,
        recebido_em timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX eventos_portao_ocorrido ON eventos_portao (portao_id, ocorrido_em DESC);
    `,
  },
  {
    id: '002_sessoes_e_pagamentos',
    sql: /* sql */ `
      -- A tarifa vigente é a mais recente. Mudar a tarifa = inserir uma linha nova.
      CREATE TABLE tarifas (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        fracao_min integer NOT NULL CHECK (fracao_min > 0),
        valor_fracao_centavos integer NOT NULL CHECK (valor_fracao_centavos >= 0),
        tolerancia_min integer NOT NULL DEFAULT 0 CHECK (tolerancia_min >= 0),
        teto_24h_centavos integer CHECK (teto_24h_centavos IS NULL OR teto_24h_centavos > 0),
        janela_saida_min integer NOT NULL DEFAULT 15 CHECK (janela_saida_min > 0),
        vigente_desde timestamptz NOT NULL DEFAULT now(),
        criada_por uuid REFERENCES usuarios (id)
      );
      -- Tabela da placa: R$ 8 por meia hora iniciada; diária ainda a definir.
      INSERT INTO tarifas (fracao_min, valor_fracao_centavos, tolerancia_min, teto_24h_centavos, janela_saida_min)
      VALUES (30, 800, 0, NULL, 15);

      CREATE TABLE sessoes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id uuid NOT NULL REFERENCES usuarios (id),
        portao_id text NOT NULL REFERENCES portoes (id),
        tarifa_id uuid NOT NULL REFERENCES tarifas (id),
        status text NOT NULL CHECK (status IN
          ('ATIVA', 'AGUARDANDO_PAGAMENTO', 'PAGA', 'ENCERRADA', 'CANCELADA')),
        entrada_em timestamptz NOT NULL,
        saida_solicitada_em timestamptz,
        valor_centavos integer NOT NULL DEFAULT 0,
        valor_pago_centavos integer NOT NULL DEFAULT 0,
        pago_em timestamptz,
        liberada_ate timestamptz,
        saida_em timestamptz,
        encerramento text CHECK (encerramento IN ('SAIDA_APP', 'MANUAL', 'PORTAO_NAO_ABRIU')),
        observacao text,
        criada_em timestamptz NOT NULL DEFAULT now()
      );
      -- No máximo uma sessão em aberto por usuário.
      CREATE UNIQUE INDEX sessoes_uma_aberta ON sessoes (usuario_id)
        WHERE status IN ('ATIVA', 'AGUARDANDO_PAGAMENTO', 'PAGA');
      CREATE INDEX sessoes_entrada ON sessoes (entrada_em DESC);

      CREATE TABLE pagamentos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        sessao_id uuid NOT NULL REFERENCES sessoes (id),
        provedor text NOT NULL,
        provedor_ref text,
        metodo text NOT NULL CHECK (metodo IN ('PIX', 'CARTAO')),
        valor_centavos integer NOT NULL CHECK (valor_centavos > 0),
        status text NOT NULL CHECK (status IN ('PENDENTE', 'APROVADO', 'RECUSADO', 'EXPIRADO', 'CANCELADO')),
        pix_copia_cola text,
        expira_em timestamptz,
        cartao_final text,
        erro text,
        criado_em timestamptz NOT NULL DEFAULT now(),
        atualizado_em timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX pagamentos_sessao ON pagamentos (sessao_id);
      CREATE INDEX pagamentos_criado ON pagamentos (criado_em DESC);

      ALTER TABLE comandos ADD COLUMN sessao_id uuid REFERENCES sessoes (id);
    `,
  },
];
