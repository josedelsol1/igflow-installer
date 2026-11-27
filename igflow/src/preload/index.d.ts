import { ElectronAPI } from '@electron-toolkit/preload';
import type { IgflowApi } from './index';

declare global {
  interface Window {
    electron: ElectronAPI;
    igflow: IgflowApi;
  }
}
