/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'true' のとき COSMIC BREACH を有効にする（.env.beta で指定） */
  readonly VITE_COSMIC?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
