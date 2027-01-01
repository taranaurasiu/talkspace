
const $ = id => document.getElementById(id);

const authView = $('authView');
const appView = $('appView');
const notice = $('authNotice');
const db = window.talkspaceDB;

// ==========================================
// GENERAL HELPERS
// ==========================================

function showNotice(message) {
  if (notice) notice.textContent = message;
}

function showApp(user) {
  authView.classList.add('hidden');
  appView.classList.remove('hidden');

  $('profileName').textContent =
    user.user_metadata?.display_name || user.user_metadata?.username || 'Your profile';

  loadProfileSettings(user);
  initializeTalkSpaceMessaging(user);
  loadTalkAIChats(user);
}

async function saveProfile(user) {
  const username = user.user_metadata?.username;
  const friendCode = user.user_metadata?.friend_code;

  if (!username || !friendCode) return;

  const { error } = await db.from('profiles').upsert({
    id: user.id,
    username,
    friend_code: friendCode
  }, { onConflict: 'id' });

  if (error) throw error;
}



// ==========================================
// PROFILE SETTINGS
// ==========================================

let talkspaceProfileRow = null;

function maskProfileEmail(email = '') {
  const [name, domain] = String(email).split('@');
  if (!domain) return 'Email unavailable';
  const visible = name.slice(0, Math.min(2, name.length));
  return `${visible}${name.length > 2 ? '•••' : '•'}@${domain}`;
}

function setSidebarAvatar(url, username = 'T') {
  const avatar = document.querySelector('.profile .avatar');
  if (!avatar) return;
  avatar.textContent = '';
  avatar.style.backgroundImage = url ? `url("${String(url).replace(/["\\]/g, '')}")` : '';
  avatar.style.backgroundSize = 'cover';
  avatar.style.backgroundPosition = 'center';
  if (!url) avatar.textContent = (username || 'T').charAt(0).toUpperCase();
}

async function loadProfileSettings(user) {
  if (!db || !user) return;
  const { data, error } = await db.from('profiles')
    .select('username, display_name, avatar_url, username_changed_at, display_name_changed_at')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.error('Could not load profile:', error);
    return;
  }

  talkspaceProfileRow = data || {};
  const username = talkspaceProfileRow.username || user.user_metadata?.username || 'Your profile';
  const displayName = talkspaceProfileRow.display_name || user.user_metadata?.display_name || username;
  $('profileName').textContent = displayName;
  const emailLine = document.getElementById('profileEmail');
  if (emailLine) emailLine.textContent = maskProfileEmail(user.email);
  setSidebarAvatar(talkspaceProfileRow.avatar_url, displayName);
}


function openEditProfile() {
  if (!talkspaceCurrentUser) return showNotice('Please log in first.');
  document.getElementById('talkspaceProfilePopup')?.remove();

  const popup = document.createElement('dialog');
  popup.id = 'talkspaceProfilePopup';
  popup.className = 'group-popup profile-popup';

  const card = document.createElement('form');
  card.className = 'dialog-card profile-dialog-card';
  card.method = 'dialog';

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'dialog-close';
  close.textContent = '×';
  close.onclick = () => { popup.close(); popup.remove(); };

  const heading = document.createElement('h2');
  heading.textContent = 'Edit profile';

  const intro = document.createElement('p');
  intro.textContent = 'Update how people see you on TalkSpace.';

  const avatarPreview = document.createElement('div');
  avatarPreview.className = 'profile-avatar-preview';

  const avatarUrl = talkspaceProfileRow?.avatar_url || '';
  let selectedPicture = avatarUrl;

  function showAvatar(picture, name) {
    if (picture) {
      avatarPreview.style.backgroundImage = `url("${picture}")`;
      avatarPreview.textContent = '';
    } else {
      avatarPreview.style.backgroundImage = '';
      avatarPreview.textContent = (name || 'T').charAt(0).toUpperCase();
    }
  }

  showAvatar(avatarUrl, talkspaceProfileRow?.display_name ||
    talkspaceCurrentUser.user_metadata?.username);

  const photoWrap = document.createElement('div');
  photoWrap.style.cssText =
    'position:relative;width:112px;height:112px;margin:16px auto 22px;';

  avatarPreview.style.cssText +=
    ';width:112px;height:112px;border-radius:50%;background-size:cover;background-position:center;overflow:hidden;';

  const photoInput = document.createElement('input');
  photoInput.type = 'file';
  photoInput.accept = 'image/*';
  photoInput.hidden = true;

  const photoButton = document.createElement('button');
  photoButton.type = 'button';
  photoButton.textContent = '✎';
  photoButton.title = 'Add photo';
  photoButton.setAttribute('aria-label', 'Add photo');
  photoButton.style.cssText =
    'position:absolute;right:0;bottom:0;width:35px;height:35px;border:2px solid white;border-radius:50%;background:#914cff;color:white;cursor:pointer;font-size:18px;';

  const photoHint = document.createElement('span');
  photoHint.textContent = 'Add photo';
  photoHint.style.cssText =
    'position:absolute;left:50%;top:100%;transform:translateX(-50%);font-size:12px;white-space:nowrap;color:white;';

  photoButton.onclick = () => photoInput.click();

  const status = document.createElement('p');
  status.className = 'profile-status';
  status.setAttribute('role', 'status');

  photoInput.onchange = () => {
    const file = photoInput.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      status.textContent = 'Please choose an image.';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      status.textContent = 'Choose an image smaller than 10 MB.';
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const img = new Image();

      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;

        const scale = Math.min(256 / img.width, 256 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;

        canvas.getContext('2d').drawImage(
          img, (256 - w) / 2, (256 - h) / 2, w, h
        );

        selectedPicture = canvas.toDataURL('image/jpeg', 0.75);
        showAvatar(selectedPicture, displayInput.value);
        status.textContent = 'Photo selected! Click Save changes.';
      };

      img.onerror = () => {
        status.textContent = 'Could not read that image.';
      };

      img.src = reader.result;
    };

    reader.readAsDataURL(file);
  };

  photoWrap.append(avatarPreview, photoButton, photoInput, photoHint);

  const displayLabel = document.createElement('label');
  displayLabel.textContent = 'Display name';

  const displayInput = document.createElement('input');
  displayInput.value =
    talkspaceProfileRow?.display_name ||
    talkspaceCurrentUser.user_metadata?.display_name ||
    talkspaceProfileRow?.username ||
    talkspaceCurrentUser.user_metadata?.username || '';
  displayInput.maxLength = 40;
  displayInput.placeholder = 'Your display name';
  displayLabel.appendChild(displayInput);

  const usernameLabel = document.createElement('label');
  usernameLabel.textContent = 'Username';

  const usernameInput = document.createElement('input');
  usernameInput.value =
    talkspaceProfileRow?.username ||
    talkspaceCurrentUser.user_metadata?.username || '';
  usernameInput.maxLength = 24;
  usernameInput.placeholder = 'yourusername';
  usernameLabel.appendChild(usernameInput);

  const email = document.createElement('p');
  email.className = 'profile-email-line';
  email.textContent = maskProfileEmail(talkspaceCurrentUser.email);

  const actions = document.createElement('div');
  actions.className = 'profile-dialog-actions';

  const switchButton = document.createElement('button');
  switchButton.type = 'button';
  switchButton.className = 'profile-secondary-button';
  switchButton.textContent = 'Switch / add account';
  switchButton.onclick = () => {
    popup.close();
    popup.remove();
    $('logoutButton').click();
  };

  const saveButton = document.createElement('button');
  saveButton.type = 'button';
  saveButton.className = 'profile-save-button';
  saveButton.textContent = 'Save changes';

  actions.append(switchButton, saveButton);

  card.append(
    close, heading, intro, photoWrap,
    displayLabel, usernameLabel, email, status, actions
  );

  popup.appendChild(card);
  document.body.appendChild(popup);
  popup.showModal();

  saveButton.onclick = async () => {
    const displayName = displayInput.value.trim();
    const username = usernameInput.value.trim();

    const oldUsername =
      talkspaceProfileRow?.username ||
      talkspaceCurrentUser.user_metadata?.username || '';

    const oldDisplay =
      talkspaceProfileRow?.display_name ||
      talkspaceCurrentUser.user_metadata?.display_name ||
      oldUsername;

    const now = Date.now();

    const usernameChangedAt = talkspaceProfileRow?.username_changed_at
      ? new Date(talkspaceProfileRow.username_changed_at).getTime() : 0;

    const displayChangedAt = talkspaceProfileRow?.display_name_changed_at
      ? new Date(talkspaceProfileRow.display_name_changed_at).getTime() : 0;

    if (!displayName || displayName.length > 40) {
      status.textContent = 'Display name must be 1–40 characters.';
      return;
    }

    if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username)) {
      status.textContent = 'Username must be 3–24 letters, numbers, _ or -.';
      return;
    }

    if (username !== oldUsername && usernameChangedAt &&
        now - usernameChangedAt < 90 * 24 * 60 * 60 * 1000) {
      status.textContent = 'You can change your username once every 3 months.';
      return;
    }

    if (displayName !== oldDisplay && displayChangedAt &&
        now - displayChangedAt < 7 * 24 * 60 * 60 * 1000) {
      status.textContent = 'You can change your display name once every 7 days.';
      return;
    }

    saveButton.disabled = true;
    status.textContent = 'Saving…';

    try {
      const metadata = {
        ...(talkspaceCurrentUser.user_metadata || {}),
        username,
        display_name: displayName
      };

      const { data: authData, error: authError } =
        await db.auth.updateUser({ data: metadata });

      if (authError) throw authError;

      const update = {
        id: talkspaceCurrentUser.id,
        username,
        friend_code: talkspaceCurrentUser.user_metadata?.friend_code || '',
        display_name: displayName,
        avatar_url: selectedPicture || null
      };

      if (username !== oldUsername) {
        update.username_changed_at = new Date().toISOString();
      }

      if (displayName !== oldDisplay) {
        update.display_name_changed_at = new Date().toISOString();
      }

      const { data, error } = await db
        .from('profiles')
        .upsert(update, { onConflict: 'id' })
        .select()
        .single();

      if (error) throw error;

      talkspaceCurrentUser = authData.user || talkspaceCurrentUser;
      talkspaceProfileRow = data || update;

      $('profileName').textContent = displayName;
      setSidebarAvatar(selectedPicture, displayName);

      status.textContent = 'Profile updated!';

      setTimeout(() => {
        popup.close();
        popup.remove();
      }, 650);

    } catch (error) {
      status.textContent = 'Could not save: ' + error.message;
      saveButton.disabled = false;
    }
  };
}

document.getElementById('editProfileButton')?.addEventListener('click', openEditProfile);


// ==========================================
// LOGIN SESSION
// ==========================================

if (!db) {
  showNotice('Database connection unavailable. Please refresh.');
} else {
  db.auth.getSession().then(async ({ data, error }) => {
    if (error) {
      showNotice('Session error: ' + error.message);
      return;
    }

    if (data.session) {
      showApp(data.session.user);

      try {
        await saveProfile(data.session.user);
      } catch (err) {
        showNotice('Profile setup needs attention: ' + err.message);
      }
    }
  });
}

// ==========================================
// AUTH TABS
// ==========================================

document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(tab => {
      tab.classList.toggle('active', tab === btn);
    });

    $('signupForm').classList.toggle(
      'hidden',
      btn.dataset.screen !== 'signup'
    );

    $('loginForm').classList.toggle(
      'hidden',
      btn.dataset.screen !== 'login'
    );

    showNotice('Welcome to TalkSpace!');
  });
});

// ==========================================
// SIGNUP
// ==========================================

$('signupForm').addEventListener('submit', async event => {
  event.preventDefault();

  const email = $('signupEmail').value.trim();
  const username = $('signupUsername').value.trim();
  const password = $('signupPassword').value;
  const confirm = $('confirmPassword').value;
  const code = $('signupCode').value.trim();

  if (!db) return showNotice('Database connection unavailable.');

  if (!email.toLowerCase().endsWith('@gmail.com')) {
    return showNotice('Please use a Gmail address.');
  }

  if (password !== confirm) {
    return showNotice('Your passwords do not match.');
  }

  if (username.length < 3 || username.length > 24) {
    return showNotice('Username must be 3–24 characters.');
  }

  if (!/^[a-zA-Z0-9_-]{4,20}$/.test(code)) {
    return showNotice(
      'Friend code must be 4–20 letters, numbers, _ or -.'
    );
  }

  showNotice('Creating your account...');

  try {
    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
          friend_code: code
        }
      }
    });

    if (error) throw error;

    if (data.session) {
      await saveProfile(data.user);
      showApp(data.user);
      showNotice('Welcome to TalkSpace!');
    } else {
      showNotice(
        'Account created! Check your email to confirm your account, then log in.'
      );
    }
  } catch (error) {
    showNotice('Signup error: ' + error.message);
  }
});

// ==========================================
// LOGIN
// ==========================================

$('loginForm').addEventListener('submit', async event => {
  event.preventDefault();

  const email = $('loginEmail').value.trim();
  const password = $('loginPassword').value;

  if (!db) return showNotice('Database connection unavailable.');

  showNotice('Logging in...');

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    await saveProfile(data.user);
    showApp(data.user);
    showNotice('You are logged in!');
  } catch (error) {
    showNotice('Login error: ' + error.message);
  }
});

// ==========================================
// PASSWORD RECOVERY
// ==========================================

$('forgotButton').addEventListener('click', async () => {
  const email = $('loginEmail').value.trim();

  if (!email) {
    return showNotice('Enter your Gmail address first.');
  }

  try {
    const { error } = await db.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });

    if (error) throw error;

    showNotice(
      'Password reset instructions sent if that account exists.'
    );
  } catch (error) {
    showNotice('Recovery error: ' + error.message);
  }
});

// ==========================================
// GOOGLE SIGN-IN
// ==========================================

$('googleButton').addEventListener('click', () => {
  showNotice(
    'Google sign-in needs to be configured in Supabase first.'
  );
});

// ==========================================
// DIALOGS
// ==========================================

function showDialog(title, description, placeholder) {
  $('dialogTitle').textContent = title;
  $('dialogText').textContent = description;
  $('dialogInput').placeholder = placeholder;
  $('simpleDialog').showModal();
}

// ==========================================
// GLOBAL CHAT STATE
// ==========================================

let talkspaceCurrentUser = null;
let talkspaceActiveRecipient = null;
let talkspaceActiveGroupId = null;

let talkspaceChannel = null;
let talkspaceGroupChannel = null;

const talkspaceDisplayedMessages = new Set();
const groupMessageIds = new Set();

// ==========================================
// LOGOUT
// ==========================================

$('logoutButton').addEventListener('click', async () => {
  if (!db) return showNotice('Database connection unavailable.');

  const { error } = await db.auth.signOut();

  if (error) {
    showNotice('Logout error: ' + error.message);
    return;
  }

  talkspaceCurrentUser = null;
  talkspaceActiveRecipient = null;
  talkspaceActiveGroupId = null;

  talkAIUserId = null;
  talkAIActiveChatId = null;
  talkAIHistory = [];

  talkspaceDisplayedMessages.clear();
  groupMessageIds.clear();

  if (talkAIChatList) talkAIChatList.innerHTML = '';
  if (talkAIMessages) showTalkAIGreeting();

  if (talkspaceChannel) {
    await db.removeChannel(talkspaceChannel);
    talkspaceChannel = null;
  }

  if (talkspaceGroupChannel) {
    await db.removeChannel(talkspaceGroupChannel);
    talkspaceGroupChannel = null;
  }

  appView.classList.add('hidden');
  authView.classList.remove('hidden');

  showNotice('You have logged out.');
});

// ==========================================
// CHAT SEARCH
// ==========================================

$('chatSearch').addEventListener('input', event => {
  const search = event.target.value.toLowerCase();

  document.querySelectorAll('.chat-item').forEach(item => {
    item.classList.toggle(
      'hidden',
      !item.textContent.toLowerCase().includes(search)
    );
  });
});

// ==========================================
// PRIVATE MESSAGING
// ==========================================

async function initializeTalkSpaceMessaging(user = null) {
  if (!db) return;

  if (!user) {
    const { data, error } = await db.auth.getUser();

    if (error || !data.user) {
      console.error('Could not identify user:', error);
      return;
    }

    user = data.user;
  }

  if (
    talkspaceCurrentUser?.id === user.id &&
    talkspaceChannel
  ) {
    return;
  }

  if (talkspaceChannel) {
    await db.removeChannel(talkspaceChannel);
    talkspaceChannel = null;
  }

  talkspaceCurrentUser = user;

  await loadTalkSpaceFriends();

  talkspaceChannel = db
    .channel('talkspace-live-messages-' + user.id)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `recipient_id=eq.${user.id}`
      },
      payload => {
        if (
          payload.new.sender_id === talkspaceActiveRecipient &&
          !talkspaceActiveGroupId
        ) {
          displayTalkSpaceMessage(payload.new);
        }

        refreshFriendPreview(payload.new.sender_id);
      }
    )
    .subscribe();

  await loadTalkSpaceGroups();
  initializeTalkSpaceGroupRealtime();
}

function displayTalkSpaceMessage(message) {
  if (talkspaceDisplayedMessages.has(message.id)) return;

  talkspaceDisplayedMessages.add(message.id);

  const row = document.createElement('div');

  row.className =
    message.sender_id === talkspaceCurrentUser.id
      ? 'message sent'
      : 'message received';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  const text = document.createElement('p');
  text.textContent = message.content;

  bubble.appendChild(text);
  row.appendChild(bubble);

  $('messages').appendChild(row);
  $('messages').scrollTop = $('messages').scrollHeight;
}

// ==========================================
// OPEN PRIVATE CONVERSATION
// ==========================================

window.openTalkSpaceConversation = async function(userId, username) {
  if (!talkspaceCurrentUser) {
    showNotice('Please log in first.');
    return;
  }

  talkspaceActiveGroupId = null;
  talkspaceActiveRecipient = userId;

  $('activeTitle').onclick = null;
  $('activeTitle').removeAttribute('data-group-clickable');
  $('activeTitle').removeAttribute('title');

  $('activeAvatar').classList.remove('group-profile-picture');

  $('groupSettingsPanel')?.remove();

  showNormalChat();

  $('welcomeScreen').classList.add('hidden');
  $('normalConversationContent').classList.remove('hidden');

  talkspaceDisplayedMessages.clear();
  $('messages').innerHTML = '';

  $('activeTitle').textContent = username;
  $('activeAvatar').textContent =
    username.charAt(0).toUpperCase();

  $('activeSubtitle').textContent = 'TalkSpace conversation';

  const currentUserId = talkspaceCurrentUser.id;

  const { data, error } = await db
    .from('messages')
    .select('*')
    .or(
      `and(sender_id.eq.${currentUserId},recipient_id.eq.${userId}),and(sender_id.eq.${userId},recipient_id.eq.${currentUserId})`
    )
    .order('created_at', { ascending: true });

  if (error) {
    showNotice('Could not load messages: ' + error.message);
    return;
  }

  if (talkspaceActiveRecipient !== userId) return;

  data.forEach(displayTalkSpaceMessage);
};

// ==========================================
// SEND PRIVATE MESSAGE
// ==========================================

$('messageForm').addEventListener('submit', async event => {
  if (talkspaceActiveGroupId) return;

  event.preventDefault();

  const input = $('messageInput');
  const content = input.value.trim();

  if (!content) return;

  if (!talkspaceCurrentUser || !talkspaceActiveRecipient) {
    showNotice('Add a friend first, then open their conversation.');
    return;
  }

  input.disabled = true;

  try {
    const { data, error } = await db
      .from('messages')
      .insert({
        sender_id: talkspaceCurrentUser.id,
        recipient_id: talkspaceActiveRecipient,
        content
      })
      .select()
      .single();

    if (error) throw error;

    displayTalkSpaceMessage(data);
    input.value = '';

    await refreshFriendPreview(talkspaceActiveRecipient);
  } catch (error) {
    showNotice('Message failed: ' + error.message);
  } finally {
    input.disabled = false;
    input.focus();
  }
});

// ==========================================
// FRIEND SYSTEM
// ==========================================

window.talkspaceRecipientId = null;

async function loadTalkSpaceFriends() {
  if (!talkspaceCurrentUser) return;

  const { data, error } = await db
    .from('friendships')
    .select('*')
    .or(
      `user1_id.eq.${talkspaceCurrentUser.id},user2_id.eq.${talkspaceCurrentUser.id}`
    );

  if (error) {
    console.error('Could not load friends:', error);
    return;
  }

  for (const friendship of data || []) {
    const friendId =
      friendship.user1_id === talkspaceCurrentUser.id
        ? friendship.user2_id
        : friendship.user1_id;

    const { data: profile, error: profileError } = await db
      .from('profiles')
      .select('username')
      .eq('id', friendId)
      .single();

    if (!profileError && profile) {
      await addFriendToSidebar(friendId, profile.username);
    }
  }
}

async function refreshFriendPreview(userId) {
  if (!talkspaceCurrentUser) return;

  const item = document.querySelector(
    `.chat-item[data-user-id="${userId}"]`
  );

  if (!item) return;

  const preview = item.querySelector('small');
  if (!preview) return;

  const { data, error } = await db
    .from('messages')
    .select('content')
    .or(
      `and(sender_id.eq.${talkspaceCurrentUser.id},recipient_id.eq.${userId}),and(sender_id.eq.${userId},recipient_id.eq.${talkspaceCurrentUser.id})`
    )
    .order('created_at', { ascending: false })
    .limit(1);

  if (error) return;

  if (data?.length) {
    const content = data[0].content;

    preview.textContent =
      content.length > 28
        ? content.slice(0, 28) + '...'
        : content;
  } else {
    preview.textContent = 'Start a conversation';
  }
}

async function addFriendToSidebar(userId, username) {
  const chatList = document.querySelector('.chat-list');

  if (!chatList) return;

  if (chatList.querySelector(`[data-user-id="${userId}"]`)) {
    return;
  }

  const item = document.createElement('button');
  item.type = 'button';
  item.className = 'chat-item';
  item.dataset.userId = userId;

  const avatar = document.createElement('span');
  avatar.className = 'avatar';
  avatar.textContent = username.charAt(0).toUpperCase();

  const details = document.createElement('span');

  const name = document.createElement('b');
  name.textContent = username;

  const preview = document.createElement('small');
  preview.textContent = 'Loading messages...';

  details.append(name, preview);
  item.append(avatar, details);

  item.addEventListener('click', () => {
    document.querySelectorAll('.chat-item').forEach(chat => {
      chat.classList.remove('active', 'selected');
    });

    item.classList.add('active');

    window.openTalkSpaceConversation(userId, username);
  });

  chatList.appendChild(item);

  await refreshFriendPreview(userId);
}

// ==========================================
// ADD FRIEND
// ==========================================

$('addFriendButton').addEventListener('click', () => {
  showDialog(
    'Add a friend',
    'Enter their exact TalkSpace friend code.',
    'Friend code'
  );
});

$('dialogAction').addEventListener('click', async event => {
  event.preventDefault();

  const friendCode = $('dialogInput').value.trim();

  if (!friendCode) {
    showNotice('Enter a friend code first.');
    return;
  }

  if (!talkspaceCurrentUser) {
    showNotice('Please log in first.');
    return;
  }

  try {
    const { data, error } = await db.rpc(
      'find_user_by_friend_code',
      { p_friend_code: friendCode }
    );

    if (error) throw error;

    if (!data || data.length === 0) {
      showNotice('No user found with that friend code.');
      return;
    }

    const friend = data[0];

    if (friend.user_id === talkspaceCurrentUser.id) {
      showNotice("You can't add yourself!");
      return;
    }

    const ids = [
      talkspaceCurrentUser.id,
      friend.user_id
    ].sort();

    const { error: saveError } = await db
      .from('friendships')
      .upsert({
        user1_id: ids[0],
        user2_id: ids[1]
      }, {
        onConflict: 'user1_id,user2_id',
        ignoreDuplicates: true
      });

    if (saveError) throw saveError;

    window.talkspaceRecipientId = friend.user_id;

    await addFriendToSidebar(friend.user_id, friend.username);

    window.openTalkSpaceConversation(
      friend.user_id,
      friend.username
    );

    $('simpleDialog').close();
    $('dialogInput').value = '';

    showNotice('Friend added: ' + friend.username + '!');
  } catch (error) {
    showNotice('Could not add friend: ' + error.message);
  }
});

// ==========================================
// TALKAI
// ==========================================

const talkAIButton = $('talkAIButton');
const talkAIView = $('talkAIView');
const talkAINewChat = $('talkAINewChat');
const talkAIMessages = $('talkAIMessages');
const talkAIForm = $('talkAIForm');
const talkAIInput = $('talkAIInput');
const talkAIChatList = $('talkAIChatList');

let talkAIMode = 'smart';
let talkAIHistory = [];
let talkAIActiveChatId = null;
let talkAIUserId = null;

function showTalkAI() {
  document.querySelectorAll('.chat-area').forEach(area => {
    area.classList.toggle('hidden', area !== talkAIView);
  });

  loadTalkAIChats();

  if (talkAIInput) talkAIInput.focus();
}

function showNormalChat() {
  if (talkAIView) talkAIView.classList.add('hidden');

  const normalChat = document.querySelector(
    '.chat-area:not(#talkAIView)'
  );

  if (normalChat) normalChat.classList.remove('hidden');
}

function addTalkAIMessage(content, type = 'received') {
  const row = document.createElement('div');
  row.className = `message ${type}`;

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  const p = document.createElement('p');
  p.textContent = content;

  bubble.appendChild(p);
  row.appendChild(bubble);
  talkAIMessages.appendChild(row);

  talkAIMessages.scrollTop = talkAIMessages.scrollHeight;

  return row;
}

function showTalkAIGreeting() {
  talkAIMessages.innerHTML = '';

  addTalkAIMessage(
    'Hey! I am TalkAI. What would you like to talk about?'
  );
}

function setTalkAIMode(mode) {
  talkAIMode = mode || 'smart';

  talkAIView.querySelectorAll('[data-mode]').forEach(button => {
    button.classList.toggle(
      'active',
      button.dataset.mode === talkAIMode
    );
  });
}

// ==========================================
// AUTOMATIC TALKAI TITLES
// ==========================================

function generateTalkAITitle(message) {
  const text = message.toLowerCase().trim();

  if (/^(hi|hello|hey|hii|heyy|yo|sup)[!.?,\s]*$/.test(text)) {
    return 'Greeting Exchange';
  }

  if (/\b(bored|boring)\b/.test(text)) return 'Boredom';
  if (/\b(joke|jokes|funny)\b/.test(text)) return 'Joke Time';
  if (/\b(homework|study|school|exam)\b/.test(text)) return 'Study Session';
  if (/\b(roblox|gaming|game)\b/.test(text)) return 'Gaming Chat';
  if (/\b(code|coding|javascript|html|css)\b/.test(text)) return 'Coding Help';

  return message.trim().split(/\s+/).slice(0, 5).join(' ')
    .replace(/\b\w/g, letter => letter.toUpperCase())
    .slice(0, 38);
}
// ==========================================
// TALKAI SAVED CONVERSATIONS
// ==========================================

function renderTalkAIChatList(chats = []) {
  if (!talkAIChatList) return;

  talkAIChatList.innerHTML = '';

  if (!chats.length) {
    const empty = document.createElement('p');
    empty.className = 'talkai-empty';
    empty.textContent = 'Your saved chats will appear here.';
    talkAIChatList.appendChild(empty);
    return;
  }

  chats.forEach(chat => {
    const wrapper = document.createElement('div');
    wrapper.className = 'talkai-chat-wrapper';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'talkai-chat-item';

    button.classList.toggle(
      'active',
      chat.id === talkAIActiveChatId
    );

    button.textContent = chat.title || 'New chat';
    button.title = chat.title || 'New chat';

    button.addEventListener('click', () => {
      openTalkAIChat(chat.id);
    });

    const menuButton = document.createElement('button');
    menuButton.type = 'button';
    menuButton.className = 'talkai-chat-menu';
    menuButton.textContent = '⋮';
    menuButton.title = 'Chat options';

    const menu = document.createElement('div');
    menu.className = 'talkai-chat-dropdown';
    menu.hidden = true;

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.textContent = 'Delete chat';

    menuButton.addEventListener('click', event => {
      event.stopPropagation();

      document.querySelectorAll('.talkai-chat-dropdown').forEach(otherMenu => {
        if (otherMenu !== menu) otherMenu.hidden = true;
      });

      menu.hidden = !menu.hidden;
    });

    deleteButton.addEventListener('click', async event => {
      event.stopPropagation();

      const confirmed = confirm(
        `Delete "${chat.title || 'New chat'}"? This cannot be undone.`
      );

      if (!confirmed) return;

      try {
        const { error } = await db
          .from('talkai_chats')
          .delete()
          .eq('id', chat.id)
          .eq('user_id', talkAIUserId);

        if (error) throw error;

        if (talkAIActiveChatId === chat.id) {
          talkAIActiveChatId = null;
          talkAIHistory = [];
          talkAIMessages.innerHTML = '';
          showTalkAIGreeting();
        }

        await loadTalkAIChats();
      } catch (error) {
        showNotice('Could not delete chat: ' + error.message);
      }
    });

    menu.appendChild(deleteButton);
    wrapper.appendChild(button);
    wrapper.appendChild(menuButton);
    wrapper.appendChild(menu);

    talkAIChatList.appendChild(wrapper);
  });
}

async function loadTalkAIChats(user = null) {
  if (!db || !talkAIChatList) return;

  try {
    if (!user) {
      const { data, error } = await db.auth.getUser();

      if (error) throw error;

      user = data.user;
    }

    if (!user) {
      renderTalkAIChatList([]);
      return;
    }

    talkAIUserId = user.id;

    const { data, error } = await db
      .from('talkai_chats')
      .select('id,title,mode,updated_at')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false });

    if (error) throw error;

    renderTalkAIChatList(data || []);
  } catch (error) {
    console.error('Could not load TalkAI chats:', error);
    renderTalkAIChatList([]);

    showNotice(
      'Could not load TalkAI history: ' + error.message
    );
  }
}

async function openTalkAIChat(chatId) {
  if (!db || !talkAIUserId) {
    await loadTalkAIChats();
  }

  if (!talkAIUserId) return;

  const { data, error } = await db
    .from('talkai_chats')
    .select('id,title,mode,messages')
    .eq('id', chatId)
    .eq('user_id', talkAIUserId)
    .single();

  if (error) {
    showNotice('Could not open this TalkAI chat: ' + error.message);
    return;
  }

  talkAIActiveChatId = data.id;
  talkAIHistory = Array.isArray(data.messages)
    ? data.messages
    : [];

  setTalkAIMode(data.mode || 'smart');

  talkAIMessages.innerHTML = '';

  if (!talkAIHistory.length) {
    showTalkAIGreeting();
  } else {
    talkAIHistory.forEach(message => {
      addTalkAIMessage(
        message.content || '',
        message.role === 'user' ? 'sent' : 'received'
      );
    });
  }

  await loadTalkAIChats();
  showTalkAI();
}

async function saveTalkAIConversation() {
  if (!talkAIUserId) {
    const { data, error } = await db.auth.getUser();

    if (error) throw error;

    if (!data.user) {
      throw new Error('Please log in to save TalkAI chats.');
    }

    talkAIUserId = data.user.id;
  }

  const firstUserMessage = talkAIHistory.find(
    message => message.role === 'user'
  );

  const title = firstUserMessage
    ? generateTalkAITitle(firstUserMessage.content)
    : 'New Chat';

  const values = {
    user_id: talkAIUserId,
    title,
    messages: talkAIHistory,
    mode: talkAIMode,
    updated_at: new Date().toISOString()
  };

  if (talkAIActiveChatId) {
    const { error } = await db
      .from('talkai_chats')
      .update(values)
      .eq('id', talkAIActiveChatId)
      .eq('user_id', talkAIUserId);

    if (error) throw error;
  } else {
    const { data, error } = await db
      .from('talkai_chats')
      .insert(values)
      .select('id')
      .single();

    if (error) throw error;

    talkAIActiveChatId = data.id;
  }

  await loadTalkAIChats();
}

// ==========================================
// TALKAI BUTTONS
// ==========================================

talkAIButton.addEventListener('click', showTalkAI);

talkAIView.querySelectorAll('[data-mode]').forEach(button => {
  button.addEventListener('click', async () => {
    setTalkAIMode(button.dataset.mode);

    if (!talkAIActiveChatId || !talkAIUserId) return;

    const { error } = await db
      .from('talkai_chats')
      .update({
        mode: talkAIMode,
        updated_at: new Date().toISOString()
      })
      .eq('id', talkAIActiveChatId)
      .eq('user_id', talkAIUserId);

    if (error) {
      console.error('Could not save TalkAI mode:', error);
    }
  });
});

talkAINewChat.addEventListener('click', () => {
  talkAIActiveChatId = null;
  talkAIHistory = [];

  setTalkAIMode('smart');
  showTalkAIGreeting();
  loadTalkAIChats();

  talkAIInput.focus();
});

// ==========================================
// TALKAI SEND MESSAGE
// ==========================================

talkAIForm.addEventListener('submit', async event => {
  event.preventDefault();

  const message = talkAIInput.value.trim();

  if (!message) return;

  if (!db) {
    addTalkAIMessage('Database connection unavailable.');
    return;
  }

  talkAIInput.disabled = true;

  const sendButton = talkAIForm.querySelector(
    'button[type="submit"]'
  );

  if (sendButton) sendButton.disabled = true;

  addTalkAIMessage(message, 'sent');
  talkAIInput.value = '';

  const loadingMessage = addTalkAIMessage(
    'TalkAI is thinking...'
  );

  try {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    if (!sessionData.session) {
      throw new Error('Please log in to use TalkAI.');
    }

    talkAIUserId = sessionData.session.user.id;

    const { data, error } = await db.functions.invoke('talkai', {
      body: {
        message,
        mode: talkAIMode,
        history: talkAIHistory.slice(-20)
      }
    });

    if (error) throw error;

    if (!data || !data.reply) {
      throw new Error(
        data?.error || 'TalkAI returned an empty response.'
      );
    }

    loadingMessage.remove();

    talkAIHistory.push(
      {
        role: 'user',
        content: message
      },
      {
        role: 'assistant',
        content: data.reply
      }
    );

    addTalkAIMessage(data.reply);

    try {
      await saveTalkAIConversation();
    } catch (saveError) {
      console.error('TalkAI save error:', saveError);

      showNotice(
        'TalkAI replied, but saving failed: ' + saveError.message
      );
    }
  } catch (error) {
    loadingMessage.remove();

    console.error('TalkAI error:', error);

    addTalkAIMessage(
      error.message ||
      'Sorry! TalkAI could not respond. Please try again.'
    );
  } finally {
    talkAIInput.disabled = false;

    if (sendButton) sendButton.disabled = false;

    talkAIInput.focus();
  }
});

// ==========================================
// GROUP STYLES
// ==========================================

const groupCSS = document.createElement('style');

groupCSS.textContent = `
.group-popup {
  width: min(92%, 440px);
  max-height: 85vh;
  overflow-y: auto;
}
.group-options {
  max-height: 270px;
  overflow-y: auto;
  margin: 12px 0;
}
.group-options label {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  margin: 6px 0;
  border: 1px solid #39264f;
  border-radius: 10px;
  background: #15101e;
  color: white;
}
.group-options input {
  width: 18px;
  height: 18px;
  accent-color: #a855ff;
}
.group-details-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
  max-height: 260px;
  overflow-y: auto;
  margin: 12px 0;
}
.group-detail-member {
  padding: 11px;
  border: 1px solid #493064;
  background: #17101f;
  color: white;
  border-radius: 10px;
}
.group-settings button,
.group-popup button {
  padding: 9px 13px;
  margin: 4px;
  color: white;
  background: #211432;
  border: 1px solid #8b3dff;
  border-radius: 9px;
}
.group-settings button:hover,
.group-popup button:hover {
  background: #492477;
}
.group-settings .delete-group,
.group-popup .delete-group {
  color: #ff7890;
  border-color: #ff4566;
}
.group-members {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 10px;
}
.group-member {
  padding: 6px 10px;
  color: #e5d4ff;
  background: #211432;
  border: 1px solid #493064;
  border-radius: 20px;
  font-size: 12px;
}
#activeTitle[data-group-clickable="true"] {
  cursor: pointer;
}
#activeTitle[data-group-clickable="true"]:hover {
  color: #bd8aff;
}
#activeAvatar.group-profile-picture {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: linear-gradient(135deg, #35145f, #8b45e8);
  border: 2px solid #9b5cff;
  font-size: 23px;
}
`;

document.head.appendChild(groupCSS);

// ==========================================
// GROUP POPUP
// ==========================================

function makeGroupPopup(title, description) {
  document.getElementById('talkspaceGroupPopup')?.remove();

  const popup = document.createElement('dialog');
  popup.id = 'talkspaceGroupPopup';
  popup.className = 'group-popup';

  const form = document.createElement('form');
  form.className = 'dialog-card';
  form.method = 'dialog';

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'dialog-close';
  close.textContent = '×';

  close.onclick = () => {
    popup.close();
    popup.remove();
  };

  const heading = document.createElement('h2');
  heading.textContent = title;

  const descriptionText = document.createElement('p');
  descriptionText.textContent = description;

  const content = document.createElement('div');
  content.id = 'groupPopupContent';

  form.append(close, heading, descriptionText, content);
  popup.appendChild(form);

  document.body.appendChild(popup);
  popup.showModal();

  return { popup, content };
}

// ==========================================
// GET FRIENDS FOR GROUPS
// ==========================================

function getTalkSpaceGroupFriends() {
  return [...document.querySelectorAll('.chat-item[data-user-id]')]
    .map(item => ({
      id: item.dataset.userId,
      name: item.querySelector('b')?.textContent || 'Friend'
    }));
}

// ==========================================
// CREATE GROUP
// ==========================================

async function openCreateGroup() {
  if (!talkspaceCurrentUser) {
    showNotice('Please log in first.');
    return;
  }

  const { popup, content } = makeGroupPopup(
    'Create a group',
    'Choose friends to invite. You can also create a group alone.'
  );

  const nameInput = document.createElement('input');
  nameInput.placeholder = 'Enter group name';
  nameInput.maxLength = 60;
  nameInput.required = true;

  const friendHeading = document.createElement('h3');
  friendHeading.textContent = 'Select friends';

  const options = document.createElement('div');
  options.className = 'group-options';

  getTalkSpaceGroupFriends().forEach(friend => {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    const name = document.createElement('span');

    checkbox.type = 'checkbox';
    checkbox.value = friend.id;
    name.textContent = friend.name;

    label.append(checkbox, name);
    options.appendChild(label);
  });

  if (!options.children.length) {
    options.textContent =
      'No friends yet. You can create a group alone.';
  }

  const createButton = document.createElement('button');
  createButton.type = 'button';
  createButton.className = 'primary';
  createButton.textContent = 'Create Group';

  content.append(
    nameInput,
    friendHeading,
    options,
    createButton
  );

  createButton.onclick = async () => {
    const name = nameInput.value.trim();

    if (!name) {
      showNotice('Enter a group name first.');
      return;
    }

    const selectedIds = [
      ...options.querySelectorAll('input:checked')
    ].map(input => input.value);

    createButton.disabled = true;
    createButton.textContent = 'Creating...';

    try {
      const { data, error } = await db.rpc(
        'create_talkspace_group',
        {
          p_name: name,
          p_member_ids: selectedIds
        }
      );

      if (error) throw error;

      const groupId = Array.isArray(data)
        ? data[0]?.id || data[0]
        : data?.id || data;

      if (!groupId) {
        throw new Error('The group was created, but no group ID was returned.');
      }

      popup.close();
      popup.remove();

      await loadTalkSpaceGroups();
      await openTalkSpaceGroup(groupId, name);

      showNotice('Your group has been created!');
    } catch (error) {
      showNotice('Group error: ' + error.message);

      createButton.disabled = false;
      createButton.textContent = 'Create Group';
    }
  };
}

const oldGroupButton = $('newGroupButton');

if (oldGroupButton) {
  const newButton = oldGroupButton.cloneNode(true);
  oldGroupButton.replaceWith(newButton);

  newButton.addEventListener('click', openCreateGroup);
}

// ==========================================
// LOAD ONLY THE USER'S GROUPS
// ==========================================

async function loadTalkSpaceGroups() {
  if (!talkspaceCurrentUser) return;

  const { data: memberships, error: membershipError } = await db
    .from('group_members')
    .select('group_id')
    .eq('user_id', talkspaceCurrentUser.id);

  if (membershipError) {
    console.error('Group membership loading error:', membershipError);
    return;
  }

  const groupIds = (memberships || []).map(
    membership => membership.group_id
  );

  document.querySelectorAll('[data-group-id]').forEach(item => {
    item.remove();
  });

  if (!groupIds.length) return;

  const { data, error } = await db
    .from('groups')
    .select('id,name')
    .in('id', groupIds)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Group loading error:', error);
    return;
  }

  (data || []).forEach(addTalkSpaceGroupToSidebar);
}

// ==========================================
// GROUP SIDEBAR
// ==========================================

function addTalkSpaceGroupToSidebar(group) {
  const list = document.querySelector('.chat-list');

  if (!list) return;

  if (list.querySelector(`[data-group-id="${group.id}"]`)) {
    return;
  }

  const item = document.createElement('button');
  item.type = 'button';
  item.className = 'chat-item';
  item.dataset.groupId = group.id;

  const avatar = document.createElement('span');
  avatar.className = 'avatar';
  avatar.textContent = 'G';

  const details = document.createElement('span');

  const name = document.createElement('b');
  name.textContent = group.name;

  const preview = document.createElement('small');
  preview.textContent = 'Group conversation';

  details.append(name, preview);
  item.append(avatar, details);

  item.onclick = () => {
    document.querySelectorAll('.chat-item').forEach(chat => {
      chat.classList.remove('active', 'selected');
    });

    item.classList.add('active');

    openTalkSpaceGroup(group.id, group.name);
  };

  list.appendChild(item);
}

// ==========================================
// GROUP REALTIME
// ==========================================

function initializeTalkSpaceGroupRealtime() {
  if (!talkspaceCurrentUser) return;

  if (talkspaceGroupChannel) {
    db.removeChannel(talkspaceGroupChannel);
    talkspaceGroupChannel = null;
  }

  talkspaceGroupChannel = db
    .channel('talkspace-groups-' + talkspaceCurrentUser.id)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'group_messages'
      },
      payload => {
        if (payload.new.group_id === talkspaceActiveGroupId) {
          displayTalkSpaceGroupMessage(payload.new);
        }
      }
    )
    .subscribe();
}

// ==========================================
// DISPLAY GROUP MESSAGE
// ==========================================

function displayTalkSpaceGroupMessage(message) {
  if (groupMessageIds.has(message.id)) return;

  groupMessageIds.add(message.id);

  const row = document.createElement('div');

  row.className =
    message.sender_id === talkspaceCurrentUser.id
      ? 'message sent'
      : 'message received';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  const text = document.createElement('p');
  text.textContent = message.content;

  bubble.appendChild(text);
  row.appendChild(bubble);

  $('messages').appendChild(row);
  $('messages').scrollTop = $('messages').scrollHeight;
}

// ==========================================
// OPEN GROUP
// ==========================================

async function openTalkSpaceGroup(groupId, groupName) {
  talkspaceActiveGroupId = groupId;
  talkspaceActiveRecipient = null;

  showNormalChat();

  $('welcomeScreen').classList.add('hidden');
  $('normalConversationContent').classList.remove('hidden');

  $('activeTitle').textContent = groupName;
  $('activeTitle').dataset.groupClickable = 'true';
  $('activeTitle').title = 'Click to view group details';

  $('activeTitle').onclick = () => {
    showTalkSpaceGroupDetails(groupId);
  };

  $('activeAvatar').textContent = '👥';
  $('activeAvatar').classList.add('group-profile-picture');

  $('activeSubtitle').textContent = 'Group conversation';

  $('messages').innerHTML = '';
  groupMessageIds.clear();

  const { data, error } = await db
    .from('group_messages')
    .select('*')
    .eq('group_id', groupId)
    .order('created_at', { ascending: true });

  if (error) {
    showNotice('Could not load group messages: ' + error.message);
    return;
  }

  if (talkspaceActiveGroupId !== groupId) return;

  data.forEach(displayTalkSpaceGroupMessage);
}

// ==========================================
// GROUP DETAILS POPUP
// ==========================================

async function showTalkSpaceGroupDetails(groupId) {
  const { popup, content } = makeGroupPopup(
    'Group details',
    'People in this group'
  );

  const list = document.createElement('div');
  list.className = 'group-details-list';
  list.textContent = 'Loading members...';

  content.appendChild(list);

  const { data, error } = await db
    .from('group_members')
    .select('user_id,role')
    .eq('group_id', groupId);

  if (error) {
    list.textContent = 'Could not load group members.';
    return;
  }

  list.innerHTML = '';

  const owner = data.some(member =>
    member.user_id === talkspaceCurrentUser.id &&
    member.role === 'owner'
  );

  for (const member of data) {
    const { data: profile } = await db
      .from('profiles')
      .select('username')
      .eq('id', member.user_id)
      .maybeSingle();

    const person = document.createElement('div');
    person.className = 'group-detail-member';

    person.textContent =
      '👤  ' + (profile?.username || 'Member') +
      (member.role === 'owner' ? ' · Owner' : '');

    list.appendChild(person);
  }

  const addButton = document.createElement('button');
  addButton.textContent = '＋ Add Friends';
  addButton.hidden = !owner;

  addButton.onclick = () => {
    popup.close();
    popup.remove();
    addTalkSpaceGroupFriends(groupId);
  };

  const deleteButton = document.createElement('button');
  deleteButton.textContent = 'Delete Group';
  deleteButton.className = 'delete-group';
  deleteButton.hidden = !owner;

  deleteButton.onclick = () => {
    popup.close();
    popup.remove();
    deleteTalkSpaceGroup(groupId);
  };

  const renameButton = document.createElement('button');
  renameButton.textContent = '✎ Edit name';
  renameButton.hidden = !owner;

  renameButton.onclick = () => {
    popup.close();
    popup.remove();
    renameTalkSpaceGroup(groupId);
  };

  content.append(
    renameButton,
    addButton,
    deleteButton
  );
}

// ==========================================
// ADD FRIENDS TO GROUP
// ==========================================

async function addTalkSpaceGroupFriends(groupId) {
  const { data: existing, error: existingError } = await db
    .from('group_members')
    .select('user_id')
    .eq('group_id', groupId);

  if (existingError) {
    showNotice(existingError.message);
    return;
  }

  const existingIds = new Set(
    (existing || []).map(member => member.user_id)
  );

  const available = getTalkSpaceGroupFriends()
    .filter(friend => !existingIds.has(friend.id));

  const { popup, content } = makeGroupPopup(
    'Add Friends',
    'Choose friends to invite to this group.'
  );

  const options = document.createElement('div');
  options.className = 'group-options';

  available.forEach(friend => {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    const name = document.createElement('span');

    checkbox.type = 'checkbox';
    checkbox.value = friend.id;
    name.textContent = friend.name;

    label.append(checkbox, name);
    options.appendChild(label);
  });

  if (!available.length) {
    options.textContent =
      'All your friends are already members.';
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Add Selected Friends';

  content.append(options, button);

  button.onclick = async () => {
    const ids = [
      ...options.querySelectorAll('input:checked')
    ].map(input => input.value);

    if (!ids.length) {
      showNotice('Select at least one friend.');
      return;
    }

    button.disabled = true;

    try {
      const { error } = await db.rpc(
        'add_talkspace_group_members',
        {
          p_group_id: groupId,
          p_member_ids: ids
        }
      );

      if (error) throw error;

      popup.close();
      popup.remove();

      showNotice('Friends added!');
    } catch (error) {
      showNotice('Could not add friends: ' + error.message);
      button.disabled = false;
    }
  };
}

// ==========================================
// RENAME GROUP
// ==========================================

async function renameTalkSpaceGroup(groupId) {
  const current = $('activeTitle').textContent;
  const name = prompt('Enter the new group name:', current);

  if (name === null) return;

  if (!name.trim()) {
    showNotice('Group name cannot be empty.');
    return;
  }

  const { error } = await db.rpc(
    'rename_talkspace_group',
    {
      p_group_id: groupId,
      p_name: name.trim()
    }
  );

  if (error) {
    showNotice('Rename failed: ' + error.message);
    return;
  }

  $('activeTitle').textContent = name.trim();

  const item = document.querySelector(
    `[data-group-id="${groupId}"]`
  );

  if (item) {
    item.querySelector('b').textContent = name.trim();
  }

  showNotice('Group name changed!');
}

// ==========================================
// DELETE GROUP
// ==========================================

async function deleteTalkSpaceGroup(groupId) {
  if (!confirm(
    'Delete this group permanently? This cannot be undone.'
  )) return;

  const { error } = await db.rpc(
    'delete_talkspace_group',
    { p_group_id: groupId }
  );

  if (error) {
    showNotice('Delete failed: ' + error.message);
    return;
  }

  document.querySelector(
    `[data-group-id="${groupId}"]`
  )?.remove();

  talkspaceActiveGroupId = null;

  $('messages').innerHTML = '';
  $('welcomeScreen').classList.remove('hidden');
  $('normalConversationContent').classList.add('hidden');

  showNotice('Group deleted.');
}

// ==========================================
// SEND GROUP MESSAGE
// ==========================================

$('messageForm').addEventListener('submit', async event => {
  if (!talkspaceActiveGroupId) return;

  event.preventDefault();
  event.stopImmediatePropagation();

  const input = $('messageInput');
  const content = input.value.trim();

  if (!content) return;

  input.disabled = true;

  try {
    const { data, error } = await db
      .from('group_messages')
      .insert({
        group_id: talkspaceActiveGroupId,
        sender_id: talkspaceCurrentUser.id,
        content
      })
      .select()
      .single();

    if (error) throw error;

    displayTalkSpaceGroupMessage(data);
    input.value = '';
  } catch (error) {
    showNotice('Group message failed: ' + error.message);
  } finally {
    input.disabled = false;
    input.focus();
  }
}, true);
// ==========================================
// TALKSPACE INVITE A FRIEND
// ==========================================

const inviteButton = document.getElementById('welcomeInviteButton');

if (inviteButton) {
  const cleanButton = inviteButton.cloneNode(true);
  inviteButton.replaceWith(cleanButton);

  cleanButton.addEventListener('click', async () => {
    const inviteLink = window.location.origin;

    try {
      await navigator.clipboard.writeText(inviteLink);
      showNotice('TalkSpace link copied! Send it to your friends.');
    } catch (error) {
      window.prompt('Copy your TalkSpace invitation link:', inviteLink);
    }
  });
}
const inviteButton = document.getElementById('welcomeInviteButton');

if (inviteButton) {
  const cleanButton = inviteButton.cloneNode(true);
  inviteButton.replaceWith(cleanButton);

  cleanButton.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    try {
      await navigator.clipboard.writeText(window.location.origin);
      showNotice('TalkSpace invitation link copied!');
    } catch (error) {
      showNotice('Could not copy invitation link.');
    }
  }, true);
}
