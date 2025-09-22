/**
 * Game API Service for React Native Minecraft Click
 * Handles communication between the game and the backend API
 * Supports both authenticated and anonymous play
 */

export interface GameState {
  blocks: number;
  blocksPerClick: number;
  blocksPerSecond: number;
  totalMined: number;
  totalClicks: number;
  upgradesOwned: number;
  startTime: number;
  playTime: number;
  upgrades: Record<string, number>;
  enchantments: Record<string, number>;
  achievements: Record<string, any>;
  username: string;
  password: string;
  highScore: number;
  lastClickTime: number;
  sessionStartTime: number;
  rebirthCount: number;
  currentBlockTier: number;
  currentBlockMultiplier: number;
  currentBlockName: string;
  toolDurability: Record<string, any>;
  activeTool: string | null;
  miningSpeed: number;
  miningCooldown: number;
  currentBlockHealth: number;
  maxBlockHealth: number;
  blockDamageDealt: number;
  currentBlockReward: number;
  currentBlockRequiredTool: string | null;
  currentBlockColor: string;
  currentBlockImage: string;
  currentBlockBitcoinValue: number;
  canMineCurrentBlock: boolean;
  miningBlockedReason: string | null;
  rareBlocksFound: number;
  specialBlocksFound: string[];
  miningPower: number;
  chestSystem: {
    isVisible: boolean;
    spawnChance: number;
    lastSpawnAttempt: number;
    spawnCooldown: number;
    activeEffects: any[];
  };
}

export interface APIResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  gameState?: GameState;
  lastSaved?: string;
  platform?: string;
  offline?: boolean;
  action?: 'saved' | 'loaded';
}

export class GameAPIService {
  private baseURL: string;
  private isAuthenticated: boolean;
  private username: string;
  private password: string;
  private offlineMode: boolean;

  constructor(baseURL: string = 'http://localhost:5002/api') {
    this.baseURL = baseURL;
    this.isAuthenticated = false;
    this.username = '';
    this.password = '';
    this.offlineMode = false;
  }

  /**
   * Set authentication credentials
   */
  setCredentials(username: string, password: string): void {
    this.username = username;
    this.password = password;
    this.isAuthenticated = !!username && !!password;
  }

  /**
   * Clear authentication credentials
   */
  clearCredentials(): void {
    this.username = '';
    this.password = '';
    this.isAuthenticated = false;
  }

  /**
   * Enable offline mode (fallback to AsyncStorage)
   */
  enableOfflineMode(): void {
    this.offlineMode = true;
    console.log('API Service: Offline mode enabled');
  }

  /**
   * Disable offline mode
   */
  disableOfflineMode(): void {
    this.offlineMode = false;
    console.log('API Service: Offline mode disabled');
  }

  /**
   * Make HTTP request with error handling
   */
  private async makeRequest<T = any>(endpoint: string, options: RequestInit = {}): Promise<APIResponse<T>> {
    if (this.offlineMode) {
      throw new Error('Offline mode - API requests disabled');
    }

    try {
      const url = `${this.baseURL}${endpoint}`;
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        ...options,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.message || 'API request failed');
      }

      return data;
    } catch (error: any) {
      console.error(`API request failed (${endpoint}):`, error);

      // If network error and we have credentials, enable offline mode
      if (error.name === 'TypeError' && this.isAuthenticated) {
        console.warn('Network error detected, enabling offline mode');
        this.enableOfflineMode();
      }

      throw error;
    }
  }

  /**
   * Register a new user
   */
  async register(username: string, password: string, email: string = ''): Promise<APIResponse> {
    try {
      const response = await this.makeRequest('/register', {
        method: 'POST',
        body: JSON.stringify({
          username,
          password,
          email,
        }),
      });

      if (response.success) {
        this.setCredentials(username, password);
      }

      return response;
    } catch (error: any) {
      return {
        success: false,
        message: error.message || 'Registration failed',
      };
    }
  }

  /**
   * Login user
   */
  async login(username: string, password: string): Promise<APIResponse> {
    try {
      const response = await this.makeRequest('/login', {
        method: 'POST',
        body: JSON.stringify({
          username,
          password,
        }),
      });

      if (response.success) {
        this.setCredentials(username, password);
      }

      return response;
    } catch (error: any) {
      return {
        success: false,
        message: error.message || 'Login failed',
      };
    }
  }

  /**
   * Check if username is available
   */
  async checkUsername(username: string): Promise<APIResponse> {
    try {
      const response = await this.makeRequest('/check-username', {
        method: 'POST',
        body: JSON.stringify({ username }),
      });

      return response;
    } catch (error: any) {
      return {
        success: false,
        available: false,
        message: error.message || 'Username check failed',
      };
    }
  }

  /**
   * Save game state to server
   */
  async saveGameState(gameState: GameState, platform: string = 'android'): Promise<APIResponse> {
    if (!this.isAuthenticated) {
      // Save to AsyncStorage as fallback
      return this.saveGameStateOffline(gameState);
    }

    try {
      const response = await this.makeRequest('/game/save', {
        method: 'POST',
        body: JSON.stringify({
          username: this.username,
          password: this.password,
          gameState,
          platform,
        }),
      });

      return response;
    } catch (error: any) {
      console.warn('Failed to save to server, falling back to AsyncStorage:', error);
      return this.saveGameStateOffline(gameState);
    }
  }

  /**
   * Load game state from server
   */
  async loadGameState(): Promise<APIResponse<GameState>> {
    if (!this.isAuthenticated) {
      // Load from AsyncStorage as fallback
      return this.loadGameStateOffline();
    }

    try {
      const response = await this.makeRequest<GameState>('/game/load', {
        method: 'POST',
        body: JSON.stringify({
          username: this.username,
          password: this.password,
        }),
      });

      return response;
    } catch (error: any) {
      console.warn('Failed to load from server, falling back to AsyncStorage:', error);
      return this.loadGameStateOffline();
    }
  }

  /**
   * Sync game state (smart sync based on timestamps)
   */
  async syncGameState(gameState: GameState, platform: string = 'android'): Promise<APIResponse<GameState>> {
    if (!this.isAuthenticated) {
      // Just save locally
      return this.saveGameStateOffline(gameState);
    }

    try {
      const response = await this.makeRequest<GameState>('/game/sync', {
        method: 'POST',
        body: JSON.stringify({
          username: this.username,
          password: this.password,
          gameState,
          platform,
        }),
      });

      return response;
    } catch (error: any) {
      console.warn('Failed to sync with server, falling back to AsyncStorage:', error);
      return this.saveGameStateOffline(gameState);
    }
  }

  /**
   * Save high score
   */
  async saveHighScore(highScoreData: any): Promise<APIResponse> {
    if (!this.isAuthenticated) {
      return {
        success: false,
        message: 'Must be logged in to save high scores',
      };
    }

    try {
      const response = await this.makeRequest('/highscores', {
        method: 'POST',
        body: JSON.stringify({
          username: this.username,
          password: this.password,
          ...highScoreData,
        }),
      });

      return response;
    } catch (error: any) {
      return {
        success: false,
        message: error.message || 'Failed to save high score',
      };
    }
  }

  /**
   * Get high scores
   */
  async getHighScores(): Promise<APIResponse> {
    try {
      const response = await this.makeRequest('/highscores', {
        method: 'GET',
      });

      return response;
    } catch (error: any) {
      return {
        success: false,
        scores: [],
        message: error.message || 'Failed to load high scores',
      };
    }
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<APIResponse> {
    try {
      const response = await this.makeRequest('/health', {
        method: 'GET',
      });

      return response;
    } catch (error: any) {
      return {
        success: false,
        status: 'unhealthy',
        message: error.message || 'Health check failed',
      };
    }
  }

  // ===== OFFLINE MODE METHODS =====

  /**
   * Save game state to AsyncStorage (offline mode)
   */
  private async saveGameStateOffline(gameState: GameState): Promise<APIResponse> {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      
      const saveData = {
        ...gameState,
        saveTime: Date.now(),
        offline: true,
      };

      await AsyncStorage.setItem('minecraftClickSave', JSON.stringify(saveData));

      return {
        success: true,
        message: 'Game saved locally (offline mode)',
        offline: true,
      };
    } catch (error: any) {
      return {
        success: false,
        message: 'Failed to save game locally',
        offline: true,
      };
    }
  }

  /**
   * Load game state from AsyncStorage (offline mode)
   */
  private async loadGameStateOffline(): Promise<APIResponse<GameState>> {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      
      const saveData = await AsyncStorage.getItem('minecraftClickSave');
      if (!saveData) {
        return {
          success: false,
          message: 'No saved game found',
          offline: true,
        };
      }

      const gameState = JSON.parse(saveData);

      return {
        success: true,
        gameState,
        offline: true,
        lastSaved: new Date(gameState.saveTime || 0).toISOString(),
      };
    } catch (error: any) {
      return {
        success: false,
        message: 'Failed to load game from AsyncStorage',
        offline: true,
      };
    }
  }

  /**
   * Clear offline save data
   */
  async clearOfflineData(): Promise<APIResponse> {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      
      await AsyncStorage.removeItem('minecraftClickSave');
      return {
        success: true,
        message: 'Offline data cleared',
      };
    } catch (error: any) {
      return {
        success: false,
        message: 'Failed to clear offline data',
      };
    }
  }

  // ===== UTILITY METHODS =====

  /**
   * Check if we're currently online
   */
  async checkOnlineStatus(): Promise<boolean> {
    try {
      const response = await this.healthCheck();
      return response.success;
    } catch (error) {
      return false;
    }
  }

  /**
   * Get connection status info
   */
  async getConnectionInfo(): Promise<{
    isAuthenticated: boolean;
    username: string;
    offlineMode: boolean;
    hasOfflineData: boolean;
  }> {
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    const offlineData = await AsyncStorage.getItem('minecraftClickSave');
    
    return {
      isAuthenticated: this.isAuthenticated,
      username: this.username,
      offlineMode: this.offlineMode,
      hasOfflineData: !!offlineData,
    };
  }
}

// Export singleton instance
export const gameAPI = new GameAPIService();
