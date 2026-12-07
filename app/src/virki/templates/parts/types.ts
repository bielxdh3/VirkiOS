export type { VkFileItem, VkFileStatus };

type VkFileStatus = 'pending' | 'running' | 'done' | 'same' | 'error' | 'locked';

/** One file in a tool screen. `seq` is the order it was added in; undo puts a removed file back by it. */
interface VkFileItem {
  id: string;
  seq: number;
  name: string;
  size: number;
  status: VkFileStatus;
  /** Size of the result (status `done`). */
  sizeAfter?: number;
  /** 0 to 1 while `running`. */
  progress?: number;
  /** Done with options that changed afterwards. */
  stale?: boolean;
  /** A password was tried and did not open the file (status `locked`). */
  wrongPassword?: boolean;
  /** Plain-language explanation for status `error` (and optionally `same`). */
  why?: { what: string; todo: string; details?: string; tag?: string };
}
