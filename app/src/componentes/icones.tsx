import type { ReactNode } from 'react';

/** Ícones de traço, os mesmos das telas do canvas. */
function Icone({ tamanho = 20, espessura = 2, children }: { tamanho?: number; espessura?: number; children: ReactNode }) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={espessura}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

type P = { tamanho?: number };

export const IconeConta = ({ tamanho }: P) => (
  <Icone tamanho={tamanho}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </Icone>
);

export const IconeVoltar = ({ tamanho }: P) => (
  <Icone tamanho={tamanho} espessura={2.2}>
    <path d="M15 18l-6-6 6-6" />
  </Icone>
);

export const IconeAvancar = ({ tamanho }: P) => (
  <Icone tamanho={tamanho} espessura={2.2}>
    <path d="M9 6l6 6-6 6" />
  </Icone>
);

export const IconeMeiaHora = ({ tamanho }: P) => (
  <Icone tamanho={tamanho}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
  </Icone>
);

export const IconeRelogio = ({ tamanho }: P) => (
  <Icone tamanho={tamanho}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Icone>
);

export const IconeMais = ({ tamanho }: P) => (
  <Icone tamanho={tamanho} espessura={2.4}>
    <path d="M12 6v12" />
    <path d="M6 12h12" />
  </Icone>
);

export const IconePortao = ({ tamanho = 22 }: P) => (
  <Icone tamanho={tamanho}>
    <path d="M3 20h18" />
    <path d="M4 20V7" />
    <path d="M20 20V7" />
    <path d="M4 9h16" />
    <path d="M8 9v11" />
    <path d="M12 9v11" />
    <path d="M16 9v11" />
  </Icone>
);

export const IconeConversa = ({ tamanho = 18 }: P) => (
  <Icone tamanho={tamanho}>
    <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L4 20l1.1-4.2A8.5 8.5 0 1 1 21 11.5z" />
  </Icone>
);

export const IconePix = ({ tamanho = 22 }: P) => (
  <Icone tamanho={tamanho}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <path d="M14 14h3v3h-3z" />
    <path d="M18 18h3v3h-3z" />
  </Icone>
);

export const IconeCartao = ({ tamanho = 22 }: P) => (
  <Icone tamanho={tamanho}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 10h18" />
    <path d="M7 15h4" />
  </Icone>
);

export const IconeCopiar = ({ tamanho = 16 }: P) => (
  <Icone tamanho={tamanho}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
  </Icone>
);

export const IconeCadeado = ({ tamanho = 16 }: P) => (
  <Icone tamanho={tamanho}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Icone>
);

export const IconeOk = ({ tamanho = 52 }: P) => (
  <Icone tamanho={tamanho} espessura={2.6}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icone>
);

export const IconeBaixar = ({ tamanho = 16 }: P) => (
  <Icone tamanho={tamanho}>
    <path d="M12 3v12" />
    <path d="M7 10l5 5 5-5" />
    <path d="M5 21h14" />
  </Icone>
);

export const IconeAlerta = ({ tamanho = 18 }: P) => (
  <Icone tamanho={tamanho}>
    <path d="M12 3l9.5 17h-19z" />
    <path d="M12 10v4" />
    <path d="M12 17.5v.01" />
  </Icone>
);
