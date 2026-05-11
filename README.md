# CodeQuest 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

CodeQuest is a mobile-first learning game teaching JavaScript to teenagers (12-16) through a space/galaxy adventure with Byte the robot as your guide.

## 🌌 Curriculum

CodeQuest features 6 complete worlds with 18 missions teaching JavaScript fundamentals:

### World 1: Launchpad Basics

- Values, variables, and strings
- Template literals and concatenation
- const vs let

### World 2: Comms & Console

- console.log, console.warn, console.error
- alert and debugging basics
- Signal management

### World 3: Gate Control

- Booleans and comparisons (===, !==, <, >, <=, >=)
- if/else statements
- Logic operators (&&, ||)

### World 4: Loop Station

- while loops and counters
- for loops and iteration patterns
- Accumulators and loop challenges

### World 5: Cargo Arrays

- Creating arrays and accessing by index
- .push(), .pop(), and .length
- Looping through arrays

### World 6: Droid Factory Functions

- Function declaration and calling
- Parameters and arguments
- Return values and composition

**Total:** 18 missions with ~200 learning steps designed with beginner-safe progression.

## Get started

### Prerequisites

Before running this project, you need to:

1. Set up a Firebase project at [firebase.google.com](https://firebase.google.com)
2. Set up an Expo project at [expo.dev](https://expo.dev)

### Environment Setup

1. Create a `.env.local` file in the root directory based on `.env.example`:

   ```bash
   cp .env.example .env.local
   ```

2. Add your Firebase credentials to `.env.local`:
   - `EXPO_PUBLIC_FIREBASE_API_KEY`: From Firebase Console → Project Settings
   - `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`: Your Firebase auth domain
   - `EXPO_PUBLIC_FIREBASE_PROJECT_ID`: Your Firebase project ID
   - `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`: Your Firebase storage bucket
   - `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`: Your Firebase messaging sender ID
   - `EXPO_PUBLIC_FIREBASE_APP_ID`: Your Firebase app ID

3. Add your Expo project ID to `.env.local`:
   - `EXPO_PUBLIC_PROJECT_ID`: From your Expo project dashboard

4. Update your `app.json`:
   - Replace `EXPO_PROJECT_ID_PLACEHOLDER` with your actual Expo project ID
   - Replace `YOUR_EXPO_OWNER_HERE` with your Expo username

### Running the Project

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
