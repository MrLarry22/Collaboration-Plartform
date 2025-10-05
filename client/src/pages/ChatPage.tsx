import React, { useState, useEffect } from 'react';
import {
  Box,
  Grid,
  Paper,
  AppBar,
  Toolbar,
  Typography,
  IconButton,
  Avatar,
  Menu,
  MenuItem,
  Chip,
  Divider,
} from '@mui/material';
import {
  Logout as LogoutIcon,
  Settings as SettingsIcon,
  Person as PersonIcon,
} from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import ChatWindow from '../components/ChatWindow';
import RoomList from '../components/RoomList';
import UserList from '../components/UserList';
import FilePanel from '../components/FilePanel';

const ChatPage: React.FC = () => {
  const { user, logout } = useAuth();
  const { connected, connectToHub, currentRoom } = useSocket();
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [selectedTab, setSelectedTab] = useState<'chat' | 'files'>('chat');

  useEffect(() => {
    if (user && !connected) {
      connectToHub();
    }
  }, [user, connected, connectToHub]);

  const handleProfileMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleProfileMenuClose = () => {
    setAnchorEl(null);
  };

  const handleLogout = () => {
    logout();
    handleProfileMenuClose();
  };

  const isMenuOpen = Boolean(anchorEl);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {/* Top App Bar */}
      <AppBar position="static" elevation={1}>
        <Toolbar>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            Collaboration Platform
          </Typography>
          
          {/* Connection Status */}
          <Chip
            label={connected ? 'Connected' : 'Disconnected'}
            color={connected ? 'success' : 'error'}
            size="small"
            sx={{ mr: 2 }}
          />

          {/* Current Room */}
          {currentRoom && (
            <Chip
              label={`Room: ${currentRoom}`}
              variant="outlined"
              size="small"
              sx={{ mr: 2, color: 'white', borderColor: 'white' }}
            />
          )}

          {/* User Avatar */}
          <IconButton
            size="large"
            edge="end"
            aria-label="account of current user"
            aria-controls="primary-search-account-menu"
            aria-haspopup="true"
            onClick={handleProfileMenuOpen}
            color="inherit"
          >
            <Avatar sx={{ width: 32, height: 32 }}>
              {user?.displayName?.charAt(0) || <PersonIcon />}
            </Avatar>
          </IconButton>
        </Toolbar>
      </AppBar>

      {/* Profile Menu */}
      <Menu
        anchorEl={anchorEl}
        anchorOrigin={{
          vertical: 'top',
          horizontal: 'right',
        }}
        keepMounted
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right',
        }}
        open={isMenuOpen}
        onClose={handleProfileMenuClose}
      >
        <MenuItem disabled>
          <Typography variant="subtitle1">{user?.displayName}</Typography>
        </MenuItem>
        <MenuItem disabled>
          <Typography variant="body2" color="textSecondary">
            {user?.email}
          </Typography>
        </MenuItem>
        <Divider />
        <MenuItem onClick={handleProfileMenuClose}>
          <SettingsIcon sx={{ mr: 1 }} />
          Settings
        </MenuItem>
        <MenuItem onClick={handleLogout}>
          <LogoutIcon sx={{ mr: 1 }} />
          Logout
        </MenuItem>
      </Menu>

      {/* Main Content */}
      <Box sx={{ display: 'flex', flexGrow: 1, overflow: 'hidden' }}>
        {/* Left Sidebar - Room List */}
        <Paper
          elevation={1}
          sx={{
            width: 280,
            borderRadius: 0,
            borderRight: '1px solid #e0e0e0',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <RoomList />
        </Paper>

        {/* Main Chat Area */}
        <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
          {/* Tab Navigation */}
          <Box sx={{ borderBottom: '1px solid #e0e0e0', p: 1 }}>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Chip
                label="Chat"
                clickable
                color={selectedTab === 'chat' ? 'primary' : 'default'}
                onClick={() => setSelectedTab('chat')}
              />
              <Chip
                label="Files"
                clickable
                color={selectedTab === 'files' ? 'primary' : 'default'}
                onClick={() => setSelectedTab('files')}
              />
            </Box>
          </Box>

          {/* Content Area */}
          <Box sx={{ flexGrow: 1, overflow: 'hidden' }}>
            {selectedTab === 'chat' ? (
              <ChatWindow />
            ) : (
              <FilePanel />
            )}
          </Box>
        </Box>

        {/* Right Sidebar - User List */}
        <Paper
          elevation={1}
          sx={{
            width: 240,
            borderRadius: 0,
            borderLeft: '1px solid #e0e0e0',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <UserList />
        </Paper>
      </Box>
    </Box>
  );
};

export default ChatPage;
