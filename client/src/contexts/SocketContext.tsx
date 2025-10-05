import React, { createContext, useContext, useEffect, useReducer, ReactNode } from 'react';
import { HubConnection, HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { useAuth } from './AuthContext';

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  content: string;
  messageType: 'text' | 'file' | 'image';
  timestamp: Date;
}

export interface ConnectedUser {
  userId: string;
  displayName: string;
  email: string;
  currentRoom?: string;
  status?: 'online' | 'away' | 'busy';
}

export interface Room {
  id: string;
  name: string;
  memberCount: number;
  members: ConnectedUser[];
}

interface SocketState {
  connection: HubConnection | null;
  connected: boolean;
  currentRoom: string | null;
  messages: ChatMessage[];
  connectedUsers: ConnectedUser[];
  typingUsers: string[];
  rooms: Room[];
  loading: boolean;
  error: string | null;
}

type SocketAction =
  | { type: 'SET_CONNECTION'; payload: HubConnection }
  | { type: 'SET_CONNECTED'; payload: boolean }
  | { type: 'SET_CURRENT_ROOM'; payload: string | null }
  | { type: 'ADD_MESSAGE'; payload: ChatMessage }
  | { type: 'SET_MESSAGES'; payload: ChatMessage[] }
  | { type: 'UPDATE_CONNECTED_USERS'; payload: ConnectedUser[] }
  | { type: 'SET_TYPING_USERS'; payload: string[] }
  | { type: 'SET_ROOMS'; payload: Room[] }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'CLEAR_MESSAGES' };

const initialState: SocketState = {
  connection: null,
  connected: false,
  currentRoom: null,
  messages: [],
  connectedUsers: [],
  typingUsers: [],
  rooms: [],
  loading: false,
  error: null,
};

const socketReducer = (state: SocketState, action: SocketAction): SocketState => {
  switch (action.type) {
    case 'SET_CONNECTION':
      return { ...state, connection: action.payload };
    case 'SET_CONNECTED':
      return { ...state, connected: action.payload };
    case 'SET_CURRENT_ROOM':
      return { ...state, currentRoom: action.payload };
    case 'ADD_MESSAGE':
      return {
        ...state,
        messages: [...state.messages, action.payload],
      };
    case 'SET_MESSAGES':
      return { ...state, messages: action.payload };
    case 'UPDATE_CONNECTED_USERS':
      return { ...state, connectedUsers: action.payload };
    case 'SET_TYPING_USERS':
      return { ...state, typingUsers: action.payload };
    case 'SET_ROOMS':
      return { ...state, rooms: action.payload };
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'CLEAR_MESSAGES':
      return { ...state, messages: [] };
    default:
      return state;
  }
};

interface SocketContextType extends SocketState {
  connectToHub: () => Promise<void>;
  disconnectFromHub: () => Promise<void>;
  joinRoom: (roomId: string) => Promise<void>;
  leaveRoom: (roomId: string) => Promise<void>;
  sendMessage: (roomId: string, content: string, messageType?: string) => Promise<void>;
  sendTyping: (roomId: string, isTyping: boolean) => void;
  updatePresence: (status: 'online' | 'away' | 'busy') => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const useSocket = (): SocketContextType => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

interface SocketProviderProps {
  children: ReactNode;
}

export const SocketProvider: React.FC<SocketProviderProps> = ({ children }) => {
  const [state, dispatch] = useReducer(socketReducer, initialState);
  const { user, token } = useAuth();

  useEffect(() => {
    if (user && token) {
      connectToHub();
    } else {
      disconnectFromHub();
    }

    return () => {
      disconnectFromHub();
    };
  }, [user, token]);

  const connectToHub = async (): Promise<void> => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      dispatch({ type: 'SET_ERROR', payload: null });

      const connection = new HubConnectionBuilder()
        .withUrl(process.env.REACT_APP_API_URL || 'http://localhost:5000', {
          accessTokenFactory: () => token || '',
        })
        .withAutomaticReconnect()
        .configureLogging(LogLevel.Information)
        .build();

      // Set up event handlers
      setupEventHandlers(connection);

      // Start the connection
      await connection.start();
      console.log('SignalR Connected');

      // Authenticate with the server
      await connection.invoke('authenticate', { token });

      dispatch({ type: 'SET_CONNECTION', payload: connection });
      dispatch({ type: 'SET_CONNECTED', payload: true });
      dispatch({ type: 'SET_LOADING', payload: false });
    } catch (error) {
      console.error('SignalR Connection Error:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to connect to server' });
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };

  const disconnectFromHub = async (): Promise<void> => {
    if (state.connection) {
      try {
        await state.connection.stop();
        console.log('SignalR Disconnected');
      } catch (error) {
        console.error('Error disconnecting:', error);
      }
    }
    dispatch({ type: 'SET_CONNECTION', payload: null as any });
    dispatch({ type: 'SET_CONNECTED', payload: false });
  };

  const setupEventHandlers = (connection: HubConnection): void => {
    // Authentication events
    connection.on('authenticated', (data) => {
      console.log('Authenticated successfully:', data.user);
    });

    connection.on('authError', (data) => {
      console.error('Authentication error:', data.message);
      dispatch({ type: 'SET_ERROR', payload: data.message });
    });

    // Room events
    connection.on('roomJoined', (data) => {
      dispatch({ type: 'SET_CURRENT_ROOM', payload: data.room.id });
      dispatch({ type: 'SET_MESSAGES', payload: data.messages });
      console.log('Joined room:', data.room.name);
    });

    connection.on('roomLeft', (data) => {
      dispatch({ type: 'SET_CURRENT_ROOM', payload: null });
      dispatch({ type: 'CLEAR_MESSAGES' });
      console.log('Left room:', data.roomId);
    });

    connection.on('userJoined', (data) => {
      console.log('User joined:', data.displayName);
    });

    connection.on('userLeft', (data) => {
      console.log('User left:', data.displayName);
    });

    // Message events
    connection.on('messageReceived', (message: ChatMessage) => {
      dispatch({ type: 'ADD_MESSAGE', payload: message });
    });

    connection.on('messageDeleted', (data) => {
      console.log('Message deleted:', data.messageId);
      // You might want to remove the message from the state here
    });

    // Typing events
    connection.on('userTyping', (data) => {
      if (data.isTyping) {
        dispatch({
          type: 'SET_TYPING_USERS',
          payload: [...state.typingUsers, data.displayName],
        });
      } else {
        dispatch({
          type: 'SET_TYPING_USERS',
          payload: state.typingUsers.filter(name => name !== data.displayName),
        });
      }
    });

    // File events
    connection.on('fileUploaded', (data) => {
      console.log('File uploaded:', data);
      // Handle file upload notification
    });

    // User presence events
    connection.on('userPresenceUpdate', (data) => {
      console.log('User presence update:', data);
      // Update user presence in the connected users list
    });

    // Error events
    connection.on('error', (data) => {
      console.error('Server error:', data.message);
      dispatch({ type: 'SET_ERROR', payload: data.message });
    });

    // Connection events
    connection.onreconnecting(() => {
      console.log('SignalR Reconnecting...');
      dispatch({ type: 'SET_CONNECTED', payload: false });
    });

    connection.onreconnected(() => {
      console.log('SignalR Reconnected');
      dispatch({ type: 'SET_CONNECTED', payload: true });
    });

    connection.onclose(() => {
      console.log('SignalR Connection Closed');
      dispatch({ type: 'SET_CONNECTED', payload: false });
    });
  };

  const joinRoom = async (roomId: string): Promise<void> => {
    if (state.connection && state.connected) {
      try {
        await state.connection.invoke('joinRoom', { roomId });
      } catch (error) {
        console.error('Error joining room:', error);
        throw error;
      }
    }
  };

  const leaveRoom = async (roomId: string): Promise<void> => {
    if (state.connection && state.connected) {
      try {
        await state.connection.invoke('leaveRoom', { roomId });
      } catch (error) {
        console.error('Error leaving room:', error);
        throw error;
      }
    }
  };

  const sendMessage = async (roomId: string, content: string, messageType = 'text'): Promise<void> => {
    if (state.connection && state.connected) {
      try {
        await state.connection.invoke('sendMessage', {
          roomId,
          content,
          messageType,
        });
      } catch (error) {
        console.error('Error sending message:', error);
        throw error;
      }
    }
  };

  const sendTyping = (roomId: string, isTyping: boolean): void => {
    if (state.connection && state.connected) {
      state.connection.invoke('typing', { roomId, isTyping }).catch((error) => {
        console.error('Error sending typing indicator:', error);
      });
    }
  };

  const updatePresence = (status: 'online' | 'away' | 'busy'): void => {
    if (state.connection && state.connected) {
      state.connection.invoke('updatePresence', { status }).catch((error) => {
        console.error('Error updating presence:', error);
      });
    }
  };

  const value: SocketContextType = {
    ...state,
    connectToHub,
    disconnectFromHub,
    joinRoom,
    leaveRoom,
    sendMessage,
    sendTyping,
    updatePresence,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};
