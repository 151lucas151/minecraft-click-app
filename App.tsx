/**
 * Minecraft Click React Native App
 * Cross-platform version of the web-based Minecraft Click game
 */

import React, { useState, useEffect } from 'react';
import {
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Alert,
} from 'react-native';
import { GameScreen } from './src/components/GameScreen';
import { gameAPI } from './src/services/GameAPIService';

function App(): React.JSX.Element {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [username, setUsername] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check if user is already authenticated
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      const connectionInfo = await gameAPI.getConnectionInfo();
      setIsAuthenticated(connectionInfo.isAuthenticated);
      setUsername(connectionInfo.username);
    } catch (error) {
      console.error('Failed to check auth status:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (username: string, password: string) => {
    try {
      setIsLoading(true);
      const result = await gameAPI.login(username, password);
      
      if (result.success) {
        setIsAuthenticated(true);
        setUsername(username);
        Alert.alert('Success', 'Login successful!');
      } else {
        Alert.alert('Error', result.message || 'Login failed');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (username: string, password: string, email?: string) => {
    try {
      setIsLoading(true);
      const result = await gameAPI.register(username, password, email);
      
      if (result.success) {
        setIsAuthenticated(true);
        setUsername(username);
        Alert.alert('Success', 'Registration successful!');
      } else {
        Alert.alert('Error', result.message || 'Registration failed');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#1a1a1a" />
        {/* Loading component would go here */}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1a1a1a" />
      <GameScreen
        onLogin={handleLogin}
        onRegister={handleRegister}
        isAuthenticated={isAuthenticated}
        username={username}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a1a',
  },
});

export default App;
