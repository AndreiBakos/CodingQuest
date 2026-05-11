import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

const WorldsScreen: React.FC = () => {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Worlds</Text>
      <Text style={styles.subtitle}>Explore coding adventures.</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  subtitle: {
    marginTop: 8,
    fontSize: 16,
  },
});

export default WorldsScreen;
