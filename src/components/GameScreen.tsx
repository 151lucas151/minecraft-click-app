import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Image,
  ScrollView,
  Alert,
  Animated,
  Easing,
  TextInput,
} from 'react-native';
import { gameAPI, GameState } from '../services/GameAPIService';

const { width, height } = Dimensions.get('window');

interface GameScreenProps {
  onLogin: (username: string, password: string) => void;
  onRegister: (username: string, password: string, email?: string) => void;
  isAuthenticated: boolean;
  username: string;
}

export const GameScreen: React.FC<GameScreenProps> = ({
  onLogin,
  onRegister,
  isAuthenticated,
  username,
}) => {
  const [gameState, setGameState] = useState<GameState>({
    blocks: 0,
    blocksPerClick: 1,
    blocksPerSecond: 0,
    totalMined: 0,
    totalClicks: 0,
    upgradesOwned: 0,
    startTime: Date.now(),
    playTime: 0,
    upgrades: {},
    enchantments: {},
    achievements: {},
    username: '',
    password: '',
    highScore: 0,
    lastClickTime: 0,
    sessionStartTime: Date.now(),
    rebirthCount: 0,
    currentBlockTier: 0,
    currentBlockMultiplier: 1,
    currentBlockName: 'Grass Block',
    toolDurability: {
      wooden_pickaxe: { current: 0, max: 60, isBroken: false },
      stone_pickaxe: { current: 0, max: 132, isBroken: false },
      iron_pickaxe: { current: 0, max: 251, isBroken: false },
      diamond_pickaxe: { current: 0, max: 1562, isBroken: false },
      netherite_pickaxe: { current: 0, max: 2032, isBroken: false },
    },
    activeTool: null,
    miningSpeed: 1.0,
    miningCooldown: 0,
    currentBlockHealth: 1,
    maxBlockHealth: 1,
    blockDamageDealt: 0,
    currentBlockReward: 1,
    currentBlockRequiredTool: null,
    currentBlockColor: '#8B4513',
    currentBlockImage: 'assets/blocks/grass.png',
    currentBlockBitcoinValue: 1,
    canMineCurrentBlock: true,
    miningBlockedReason: null,
    rareBlocksFound: 0,
    specialBlocksFound: [],
    miningPower: 1.0,
    chestSystem: {
      isVisible: false,
      spawnChance: 1/30,
      lastSpawnAttempt: 0,
      spawnCooldown: 30000,
      activeEffects: [],
    },
  });

  const [isLoading, setIsLoading] = useState(true);
  const [showAuth, setShowAuth] = useState(!isAuthenticated);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authForm, setAuthForm] = useState({
    username: '',
    password: '',
    email: '',
  });

  // Animation values
  const blockScale = useState(new Animated.Value(1))[0];
  const blockRotation = useState(new Animated.Value(0))[0];
  const chestOpacity = useState(new Animated.Value(0))[0];

  // Load game state on mount
  useEffect(() => {
    loadGame();
  }, []);

  // Game loop
  useEffect(() => {
    const interval = setInterval(() => {
      updateGame();
    }, 1000);

    return () => clearInterval(interval);
  }, [gameState]);

  // Auto-save every 10 seconds
  useEffect(() => {
    const autoSaveInterval = setInterval(() => {
      saveGame();
    }, 10000);

    return () => clearAutoSaveInterval;
  }, [gameState]);

  const loadGame = async () => {
    try {
      setIsLoading(true);
      const result = await gameAPI.loadGameState();
      
      if (result.success && result.gameState) {
        setGameState(result.gameState);
        console.log('Game loaded successfully', result.offline ? '(offline)' : '(online)');
      }
    } catch (error) {
      console.error('Failed to load game:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveGame = async () => {
    try {
      await gameAPI.saveGameState(gameState, 'android');
    } catch (error) {
      console.warn('Auto-save failed:', error);
    }
  };

  const updateGame = () => {
    setGameState(prevState => {
      const newState = { ...prevState };
      
      // Add passive income
      if (newState.blocksPerSecond > 0) {
        newState.blocks += newState.blocksPerSecond;
        newState.totalMined += newState.blocksPerSecond;
      }

      // Update play time
      const currentTime = Date.now();
      newState.playTime = currentTime - newState.startTime;

      // Handle chest spawning
      handleChestSpawning(newState);

      // Update chest effects
      updateChestEffects(newState);

      return newState;
    });
  };

  const handleChestSpawning = (state: GameState) => {
    const now = Date.now();
    const chestSystem = state.chestSystem;

    if (now - chestSystem.lastSpawnAttempt < chestSystem.spawnCooldown) {
      return;
    }

    if (chestSystem.isVisible) {
      return;
    }

    if (Math.random() < chestSystem.spawnChance) {
      spawnChest(state);
    }

    chestSystem.lastSpawnAttempt = now;
  };

  const spawnChest = (state: GameState) => {
    state.chestSystem.isVisible = true;
    
    // Animate chest appearance
    Animated.sequence([
      Animated.timing(chestOpacity, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const updateChestEffects = (state: GameState) => {
    const now = Date.now();
    state.chestSystem.activeEffects = state.chestSystem.activeEffects.filter(
      effect => effect.endTime > now
    );
  };

  const handleMine = useCallback(() => {
    setGameState(prevState => {
      const newState = { ...prevState };
      
      // Calculate blocks to add
      let blocksToAdd = newState.blocksPerClick;
      
      // Apply mining power multiplier
      blocksToAdd = Math.floor(blocksToAdd * newState.miningPower);
      
      // Apply chest effects
      const profitMultiplier = getChestEffectMultiplier(newState, 'profit_multiplier');
      const speedMultiplier = getChestEffectMultiplier(newState, 'speed_multiplier');
      const speedPenalty = getChestEffectMultiplier(newState, 'speed_penalty');
      
      blocksToAdd = Math.floor(blocksToAdd * profitMultiplier * speedMultiplier * speedPenalty);
      
      newState.blocks += blocksToAdd;
      newState.totalMined += blocksToAdd;
      newState.totalClicks++;
      newState.lastClickTime = Date.now();

      // Animate block
      animateBlock();

      return newState;
    });
  }, [gameState]);

  const getChestEffectMultiplier = (state: GameState, effectType: string): number => {
    const activeEffects = state.chestSystem.activeEffects;
    const now = Date.now();
    
    let multiplier = 1;
    activeEffects.forEach(effect => {
      if (effect.type === effectType && effect.endTime > now) {
        multiplier *= effect.value;
      }
    });
    
    return multiplier;
  };

  const animateBlock = () => {
    // Scale animation
    Animated.sequence([
      Animated.timing(blockScale, {
        toValue: 1.2,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(blockScale, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();

    // Rotation animation
    Animated.timing(blockRotation, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      blockRotation.setValue(0);
    });
  };

  const openMysteryChest = () => {
    setGameState(prevState => {
      const newState = { ...prevState };
      
      // Hide chest
      newState.chestSystem.isVisible = false;
      chestOpacity.setValue(0);

      // Determine effect
      const effects = [
        // Good effects (70% chance)
        { type: 'profit_multiplier', value: 10, duration: 15 * 60 * 1000, name: 'x10 Profit for 15 minutes!' },
        { type: 'block_bonus', value: 100000, name: '+100,000 Blocks!' },
        { type: 'speed_multiplier', value: 5, duration: 10 * 60 * 1000, name: 'x5 Mining Speed for 10 minutes!' },
        { type: 'block_bonus', value: 50000, name: '+50,000 Blocks!' },
        { type: 'profit_multiplier', value: 5, duration: 20 * 60 * 1000, name: 'x5 Profit for 20 minutes!' },
        
        // Bad effects (30% chance)
        { type: 'block_penalty', value: -100000, name: '-100,000 Blocks!' },
        { type: 'block_penalty', value: -50000, name: '-50,000 Blocks!' },
        { type: 'speed_penalty', value: 0.5, duration: 5 * 60 * 1000, name: 'x0.5 Mining Speed for 5 minutes!' },
      ];

      const randomEffect = effects[Math.floor(Math.random() * effects.length)];
      const now = Date.now();

      if (randomEffect.type === 'block_bonus') {
        newState.blocks = Math.max(0, newState.blocks + randomEffect.value);
      } else if (randomEffect.type === 'block_penalty') {
        newState.blocks = Math.max(0, newState.blocks + randomEffect.value);
      } else if (randomEffect.duration) {
        newState.chestSystem.activeEffects.push({
          type: randomEffect.type,
          value: randomEffect.value,
          endTime: now + randomEffect.duration,
        });
      }

      Alert.alert('Mystery Chest Opened!', randomEffect.name);

      return newState;
    });
  };

  const handleAuth = async () => {
    if (authMode === 'login') {
      await onLogin(authForm.username, authForm.password);
    } else {
      await onRegister(authForm.username, authForm.password, authForm.email);
    }
  };

  const formatNumber = (num: number): string => {
    if (num < 1000) return num.toString();
    if (num < 1000000) return (num / 1000).toFixed(1) + 'K';
    if (num < 1000000000) return (num / 1000000).toFixed(1) + 'M';
    if (num < 1000000000000) return (num / 1000000000).toFixed(1) + 'B';
    return (num / 1000000000000).toFixed(1) + 'T';
  };

  const getBlockImageSource = () => {
    // Map block names to image sources
    const blockImages: Record<string, any> = {
      'Grass Block': require('../assets/images/blocks/grass.png'),
      'Dirt': require('../assets/images/blocks/dirt.png'),
      'Cobblestone': require('../assets/images/blocks/cobblestone.png'),
      'Iron Ore': require('../assets/images/blocks/iron.png'),
      'Coal Ore': require('../assets/images/blocks/coal.png'),
      'Gold Ore': require('../assets/images/blocks/gold.png'),
      'Diamond Ore': require('../assets/images/blocks/diamond.png'),
      'Emerald Ore': require('../assets/images/blocks/emerald.png'),
      'Netherite Block': require('../assets/images/blocks/netherite.png'),
    };

    return blockImages[gameState.currentBlockName] || blockImages['Grass Block'];
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading Minecraft Click...</Text>
      </View>
    );
  }

  if (showAuth) {
    return (
      <View style={styles.authContainer}>
        <Text style={styles.title}>Minecraft Click</Text>
        <Text style={styles.subtitle}>Made by Lucas Bishop</Text>
        
        <View style={styles.authForm}>
          <TextInput
            style={styles.input}
            placeholder="Username"
            value={authForm.username}
            onChangeText={(text) => setAuthForm(prev => ({ ...prev, username: text }))}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={authForm.password}
            onChangeText={(text) => setAuthForm(prev => ({ ...prev, password: text }))}
          />
          {authMode === 'register' && (
            <TextInput
              style={styles.input}
              placeholder="Email (optional)"
              value={authForm.email}
              onChangeText={(text) => setAuthForm(prev => ({ ...prev, email: text }))}
            />
          )}
          
          <TouchableOpacity style={styles.authButton} onPress={handleAuth}>
            <Text style={styles.authButtonText}>
              {authMode === 'login' ? 'Login' : 'Register'}
            </Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.switchModeButton}
            onPress={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
          >
            <Text style={styles.switchModeText}>
              {authMode === 'login' ? 'Need an account? Register' : 'Have an account? Login'}
            </Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.offlineButton}
            onPress={() => setShowAuth(false)}
          >
            <Text style={styles.offlineButtonText}>Play Offline</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const rotation = blockRotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerText}>Minecraft Click</Text>
        {isAuthenticated && (
          <Text style={styles.usernameText}>Welcome, {username}!</Text>
        )}
      </View>

      {/* Stats */}
      <View style={styles.statsContainer}>
        <Text style={styles.statText}>Blocks: {formatNumber(gameState.blocks)}</Text>
        <Text style={styles.statText}>Blocks/Click: {formatNumber(gameState.blocksPerClick)}</Text>
        <Text style={styles.statText}>Blocks/Second: {formatNumber(gameState.blocksPerSecond)}</Text>
        <Text style={styles.statText}>Total Mined: {formatNumber(gameState.totalMined)}</Text>
      </View>

      {/* Mining Area */}
      <View style={styles.miningArea}>
        <TouchableOpacity style={styles.mineButton} onPress={handleMine}>
          <Animated.View
            style={[
              styles.blockContainer,
              {
                transform: [
                  { scale: blockScale },
                  { rotate: rotation },
                ],
              },
            ]}
          >
            <Image
              source={getBlockImageSource()}
              style={styles.blockImage}
              resizeMode="contain"
            />
          </Animated.View>
        </TouchableOpacity>

        {/* Mystery Chest */}
        {gameState.chestSystem.isVisible && (
          <Animated.View
            style={[
              styles.chestContainer,
              { opacity: chestOpacity },
            ]}
          >
            <TouchableOpacity onPress={openMysteryChest}>
              <Text style={styles.chestIcon}>📦</Text>
            </TouchableOpacity>
          </Animated.View>
        )}
      </View>

      {/* Current Block Info */}
      <View style={styles.blockInfoContainer}>
        <Text style={styles.blockNameText}>{gameState.currentBlockName}</Text>
        <Text style={styles.blockRewardText}>
          Reward: {formatNumber(gameState.currentBlockReward)} blocks
        </Text>
      </View>

      {/* Chest Effects */}
      {gameState.chestSystem.activeEffects.length > 0 && (
        <View style={styles.effectsContainer}>
          <Text style={styles.effectsTitle}>Active Effects:</Text>
          {gameState.chestSystem.activeEffects.map((effect, index) => (
            <Text key={index} style={styles.effectText}>
              {effect.type}: {effect.value}x
            </Text>
          ))}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
  },
  loadingText: {
    color: '#fff',
    fontSize: 18,
  },
  container: {
    flex: 1,
    backgroundColor: '#1a1a1a',
  },
  header: {
    padding: 20,
    alignItems: 'center',
    backgroundColor: '#2a2a2a',
  },
  headerText: {
    color: '#4CAF50',
    fontSize: 24,
    fontWeight: 'bold',
  },
  usernameText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 5,
  },
  statsContainer: {
    padding: 15,
    backgroundColor: '#2a2a2a',
    margin: 10,
    borderRadius: 10,
  },
  statText: {
    color: '#fff',
    fontSize: 16,
    marginVertical: 2,
  },
  miningArea: {
    alignItems: 'center',
    padding: 20,
    position: 'relative',
  },
  mineButton: {
    padding: 10,
  },
  blockContainer: {
    width: 200,
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  blockImage: {
    width: '100%',
    height: '100%',
  },
  chestContainer: {
    position: 'absolute',
    top: 20,
    left: 20,
    width: 60,
    height: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chestIcon: {
    fontSize: 40,
  },
  blockInfoContainer: {
    padding: 15,
    backgroundColor: '#2a2a2a',
    margin: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  blockNameText: {
    color: '#4CAF50',
    fontSize: 18,
    fontWeight: 'bold',
  },
  blockRewardText: {
    color: '#fff',
    fontSize: 14,
    marginTop: 5,
  },
  effectsContainer: {
    padding: 15,
    backgroundColor: '#2a2a2a',
    margin: 10,
    borderRadius: 10,
  },
  effectsTitle: {
    color: '#FFD700',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  effectText: {
    color: '#fff',
    fontSize: 14,
    marginVertical: 2,
  },
  authContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    padding: 20,
  },
  title: {
    color: '#4CAF50',
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  subtitle: {
    color: '#888',
    fontSize: 16,
    marginBottom: 40,
  },
  authForm: {
    width: '100%',
    maxWidth: 300,
  },
  input: {
    backgroundColor: '#2a2a2a',
    color: '#fff',
    padding: 15,
    borderRadius: 8,
    marginBottom: 15,
    fontSize: 16,
  },
  authButton: {
    backgroundColor: '#4CAF50',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 15,
  },
  authButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  switchModeButton: {
    alignItems: 'center',
    marginBottom: 15,
  },
  switchModeText: {
    color: '#4CAF50',
    fontSize: 14,
  },
  offlineButton: {
    alignItems: 'center',
  },
  offlineButtonText: {
    color: '#888',
    fontSize: 14,
  },
});
