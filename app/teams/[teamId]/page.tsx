"use client";

import { useState, useEffect, useRef, useCallback } from 'react';
import '../../account/account.css';
import './team-room.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Users, Send, LogOut, Moon, Sun } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useRouter, useParams } from 'next/navigation';

// TradingView Chart Component
const TradingViewChart = () => {
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chartRef.current) {
      // Clear any existing content
      chartRef.current.innerHTML = '';
      
      // Create TradingView widget container
      const widgetContainer = document.createElement('div');
      widgetContainer.className = 'tradingview-widget-container';
      widgetContainer.style.height = '100%';
      widgetContainer.style.width = '100%';
      
      const widgetDiv = document.createElement('div');
      widgetDiv.className = 'tradingview-widget-container__widget';
      widgetDiv.style.height = 'calc(100% - 32px)';
      widgetDiv.style.width = '100%';
      
      const copyrightDiv = document.createElement('div');
      copyrightDiv.className = 'tradingview-widget-copyright';
      copyrightDiv.innerHTML = '<a href="https://www.tradingview.com/" rel="noopener nofollow" target="_blank"><span className="blue-text">Track all markets on TradingView</span></a>';
      
      widgetContainer.appendChild(widgetDiv);
      widgetContainer.appendChild(copyrightDiv);
      chartRef.current.appendChild(widgetContainer);
      
      // Create and append the script
      const script = document.createElement('script');
      script.type = 'text/javascript';
      script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
      script.async = true;
      script.innerHTML = JSON.stringify({
        "autosize": true,
        "symbol": "FX:EURUSD",
        "interval": "60",
        "timezone": "Etc/UTC",
        "theme": "dark",
        "style": "1",
        "locale": "en",
        "enable_publishing": false,
        "allow_symbol_change": true,
        "calendar": false,
        "hide_side_toolbar": false,
        "support_host": "https://www.tradingview.com"
      });
      
      widgetDiv.appendChild(script);
    }
  }, []);

  return (
    <div 
      ref={chartRef} 
      style={{ 
        width: '100%', 
        height: '100%',
        backgroundColor: '#1f2937',
        position: 'relative'
      }}
    />
  );
};

interface TeamMember {
  id: string;
  user_id: string;
  role: string;
  profiles?: {
    username: string;
    full_name: string;
  };
}

interface ChatMessage {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  profiles?: {
    username: string;
    full_name: string;
  };
}

interface Team {
  id: string;
  name: string;
  description: string;
}

export default function TeamRoomPage() {
  const router = useRouter();
  const params = useParams();
  const teamId = params.teamId as string;
  
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connectionStatus, setConnectionStatus] = useState('Connected');
  
  const [newMessage, setNewMessage] = useState('');
  const [isOnline, setIsOnline] = useState(true);
  const [lastMessageTime, setLastMessageTime] = useState<Date | null>(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isPollingRef = useRef(false);

  useEffect(() => {
    initializeTeamRoom();
    
    // Cleanup on unmount
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [teamId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const initializeTeamRoom = async () => {
    try {
      setLoading(true);
      setError('');
      setConnectionStatus('Checking authentication...');

      // Step 1: Check user authentication
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      
      if (authError || !user) {
        console.error('Auth error:', authError);
        setError('Please log in to access team rooms');
        router.push('/auth/login');
        return;
      }

      setCurrentUser(user);
      setConnectionStatus('Loading team data...');

      // Step 2: Check if team exists and user is a member
      const { data: membership, error: membershipError } = await supabase
        .from('team_members')
        .select(`
          *,
          teams (
            id,
            name,
            description
          )
        `)
        .eq('team_id', teamId)
        .eq('user_id', user.id)
        .single();

      if (membershipError || !membership) {
        console.error('Membership error:', membershipError);
        setError('You are not a member of this team or the team does not exist');
        setLoading(false);
        return;
      }

      setTeam(membership.teams as Team);
      setConnectionStatus('Loading team members...');

      // Step 3: Load team members (with error handling)
      try {
        const { data: membersData, error: membersError } = await supabase
          .from('team_members')
          .select(`
            *,
            profiles (
              username,
              full_name
            )
          `)
          .eq('team_id', teamId);

        if (!membersError && membersData) {
          setMembers(membersData);
        } else {
          console.warn('Could not load members:', membersError);
          setMembers([]);
        }
      } catch (err) {
        console.warn('Members loading failed:', err);
        setMembers([]);
      }

      setConnectionStatus('Loading chat history...');

      // Step 4: Load recent messages (with error handling)
      try {
        await loadMessages();
      } catch (err) {
        console.warn('Messages loading failed:', err);
        setMessages([]);
      }

      setConnectionStatus('Connected');

      setLoading(false);

    } catch (err) {
      console.error('Team room initialization error:', err);
      setError('Failed to load team room. Please try again.');
      setLoading(false);
    }
  };

  const loadMessages = async () => {
    try {
      setIsLoadingMessages(true);
      console.log('Loading messages for team:', teamId);
      console.log('Current user:', currentUser?.id);
      
      const { data: messagesData, error: messagesError } = await supabase
        .from('team_messages')
        .select(`
          id,
          user_id,
          content,
          created_at,
          team_id
        `)
        .eq('team_id', teamId)
        .order('created_at', { ascending: true })
        .limit(100);

      if (!messagesError && messagesData) {
        console.log('Messages loaded:', messagesData.length);
        
        // Get user profiles separately to avoid join issues
        const userIds = [...new Set(messagesData.map(msg => msg.user_id))];
        console.log('Getting profiles for user IDs:', userIds);
        
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, username, full_name')
          .in('id', userIds);
        
        console.log('Profiles loaded:', profiles);
        
        // Combine messages with profile data
        const messagesWithProfiles = messagesData.map(message => ({
          ...message,
          profiles: profiles?.find(p => p.id === message.user_id)
        }));
        
        console.log('Messages with profiles:', messagesWithProfiles);
        setMessages(messagesWithProfiles);
      } else {
        console.warn('Messages query error:', messagesError);
        console.warn('Error details:', messagesError?.details);
        console.warn('Error hint:', messagesError?.hint);
        setMessages([]);
      }
    } catch (err) {
      console.error('Load messages error:', err);
      setMessages([]);
    } finally {
      setIsLoadingMessages(false);
    }
  };

  // Real-time message polling with smart intervals
  const startMessagePolling = useCallback(() => {
    if (isPollingRef.current || !currentUser) return;
    
    isPollingRef.current = true;
    
    // Moderate polling when active (every 5 seconds to avoid conflicts)
    const pollMessages = async () => {
      try {
        await loadMessages();
        setConnectionStatus('🟢 Live');
        setIsOnline(true);
      } catch (error) {
        console.error('Polling error:', error);
        setConnectionStatus('🔴 Reconnecting...');
        setIsOnline(false);
      }
    };
    
    // Set up interval - 5 seconds to avoid message conflicts
    pollIntervalRef.current = setInterval(pollMessages, 5000);
    
    // Slow down polling when tab is not visible (save resources)
    const handleVisibilityChange = () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
      
      if (document.hidden) {
        // Slower polling when tab is hidden (every 15 seconds)
        pollIntervalRef.current = setInterval(pollMessages, 15000);
      } else {
        // Normal polling when tab is active (every 5 seconds)
        pollIntervalRef.current = setInterval(pollMessages, 5000);
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
      isPollingRef.current = false;
    };
  }, [currentUser]);

  useEffect(() => {
    if (team && currentUser) {
      const cleanup = startMessagePolling();
      return cleanup;
    }
  }, [team, currentUser, startMessagePolling]);

  // Optimistic message sending for instant feedback
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !currentUser) return;

    const messageToSend = newMessage.trim();
    console.log('Sending message:', messageToSend);
    console.log('Team ID:', teamId);
    console.log('User ID:', currentUser.id);
    
    try {
      const { data, error } = await supabase
        .from('team_messages')
        .insert({
          team_id: teamId,
          user_id: currentUser.id,
          content: messageToSend
        })
        .select('id, user_id, content, created_at, team_id');

      if (error) {
        console.error('Error sending message:', error);
        console.error('Error details:', error.details);
        console.error('Error hint:', error.hint);
        console.error('Error code:', error.code);
        setError('Failed to send message. Please try again.');
        return;
      }

      console.log('Message sent successfully:', data);
      setNewMessage(''); // Clear input only after successful send
      
      // Add the new message immediately with user profile
      if (data && data.length > 0) {
        const newMessage = {
          ...data[0],
          profiles: {
            username: userProfile?.username || 'You',
            full_name: userProfile?.full_name || 'You'
          }
        };
        setMessages(prev => [...prev, newMessage]);
      }
      
      // Also reload messages after a short delay to sync with other users
      setTimeout(async () => {
        await loadMessages();
      }, 500);
      
    } catch (err) {
      console.error('Send message error:', err);
      setError('Failed to send message. Please try again.');
    }
  };

  // Enhanced user presence detection
  const [userProfile, setUserProfile] = useState<any>(null);
  
  useEffect(() => {
    const loadUserProfile = async () => {
      if (!currentUser) return;
      
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('username, full_name')
          .eq('id', currentUser.id)
          .single();
          
        setUserProfile(profile);
      } catch (err) {
        console.warn('Could not load user profile:', err);
      }
    };
    
    loadUserProfile();
  }, [currentUser]);

  // Auto-scroll with smooth animation
  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ 
        behavior: 'smooth',
        block: 'end'
      });
    }
  };

  // Typing indicator simulation
  const [isTyping, setIsTyping] = useState(false);
  
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewMessage(e.target.value);
    
    // Show typing indicator
    setIsTyping(true);
    setTimeout(() => setIsTyping(false), 1000);
  };

  // Enhanced message rendering with status indicators
  const renderMessage = (message: any) => {
    const isOwnMessage = message.user_id === currentUser?.id;
    
    // Get display name with better fallback logic
    let authorName = 'Unknown User';
    if (isOwnMessage) {
      authorName = 'You';
    } else if (message.profiles) {
      // Prefer full_name, fallback to username
      authorName = message.profiles.full_name || message.profiles.username || 'Unknown User';
    } else {
      // If no profile found, try to get it from members list
      const member = members.find(m => m.user_id === message.user_id);
      if (member?.profiles) {
        authorName = member.profiles.full_name || member.profiles.username || 'Unknown User';
      } else {
        authorName = `User ${message.user_id.substring(0, 8)}`;
      }
    }
    
    return (
      <div key={message.id} className={`chat-message ${isOwnMessage ? 'own-message' : ''}`}>
        <div className="message-header">
          <span className="message-author">
            {authorName}
          </span>
          <div className="message-meta">
            <span className="message-time">
              {formatTime(message.created_at)}
            </span>
          </div>
        </div>
        <div className="message-content">
          {message.content}
        </div>
      </div>
    );
  };

  // Connection status with better UX
  const getConnectionStatusColor = () => {
    if (connectionStatus.includes('🟢')) return 'connected';
    if (connectionStatus.includes('🔴')) return 'reconnecting';
    return 'connected';
  };
    
  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const toggleTheme = () => {
    setIsDarkMode(!isDarkMode);
  };

  const formatTime = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleTimeString([], { 
        hour: '2-digit', 
        minute: '2-digit' 
      });
    } catch {
      return 'Unknown time';
    }
  };

  const goBackToTeams = () => {
    router.push('/teams');
  };

  // Loading state
  if (loading) {
    return (
      <div className={`loading-container ${isDarkMode ? 'theme-dark' : 'theme-light'}`}>
        <div className="text-center">
          <div className="loading-spinner"></div>
          <p className="loading-text">{connectionStatus}</p>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className={`loading-container ${isDarkMode ? 'theme-dark' : 'theme-light'}`}>
        <div className="text-center">
          <p className="error-text">{error}</p>
          <div className="mt-4 space-x-4">
            <Button onClick={goBackToTeams} className="btn-primary">
              Back to Teams
            </Button>
            <Button onClick={initializeTeamRoom} variant="outline">
              Try Again
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`team-room-page ${isDarkMode ? 'theme-dark' : 'theme-light'}`}>
      {/* Team Room Header */}
      <div className="team-room-header">
        <div className="header-left">
          <Button 
            onClick={goBackToTeams}
            variant="ghost"
            className="back-button"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Teams
          </Button>
          <div className="team-info">
            <h1 className="team-name">{team?.name || 'Team Room'}</h1>
            <div className="team-stats">
              <Users className="w-4 h-4" />
              <span>{members.length} members</span>
            </div>
          </div>
        </div>

        <div className="header-controls">
          <Badge variant="secondary" className={`connection-status ${getConnectionStatusColor()}`}>
            {connectionStatus}
          </Badge>
          
          <button className="btn-theme" onClick={toggleTheme}>
            {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          
          <button onClick={handleLogout} className="btn-logout">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="team-room-content">
        {/* Chart Placeholder Section (70% height) */}
        <div className="chart-section">
          <div className="chart-container">
            <TradingViewChart />
          </div>
        </div>

        {/* Chat Section (30% height) */}
        <div className="chat-section">
          <div className="chat-header">
            <h3>💬 Team Chat</h3>
            <Badge variant="outline">{messages.length} messages</Badge>
          </div>
          
          <div className="chat-messages">
            {messages.length === 0 ? (
              <div className="empty-chat">
                <p>No messages yet. Start the conversation! 👋</p>
              </div>
            ) : (
              messages.map(renderMessage)
            )}
            {isTyping && (
              <div className="typing-indicator">
                <span>Someone is typing...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSendMessage} className="chat-input-form">
            <div className="chat-input-container">
              <Input
                type="text"
                placeholder="Type a message..."
                value={newMessage}
                onChange={handleInputChange}
                className="chat-input"
                disabled={!currentUser}
                onKeyPress={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage(e);
                  }
                }}
              />
              <Button 
                type="submit" 
                disabled={!newMessage.trim() || !currentUser} 
                className={`send-button ${!isOnline ? 'offline' : ''}`}
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
            {!isOnline && (
              <div className="offline-indicator">
                <span>⚠️ Reconnecting... Messages will be sent when connection is restored.</span>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}