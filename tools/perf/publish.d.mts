export function publish(): Promise<{
  readonly url: string;
  filesOf(world: string): Promise<readonly { readonly path: string; readonly bytes: number }[]>;
  publishNewVersion(): Promise<void>;
  disconnect(): Promise<void>;
  close(): Promise<void>;
}>;
