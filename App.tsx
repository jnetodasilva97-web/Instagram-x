import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView,
  Platform, SafeAreaView, ScrollView, StyleSheet, Text, TextInput,
  TouchableOpacity, View
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { Session } from '@supabase/supabase-js';
import { supabase } from './src/lib/supabase';

type Profile = { id: string; username: string; full_name: string | null; avatar_url: string | null; bio: string | null };
type Post = { id: string; user_id: string; caption: string | null; media_url: string; created_at: string; profiles: Profile; likes: { user_id: string }[] };

const C = { bg:'#0c0c0f', panel:'#17171c', line:'#292932', text:'#f7f7fa', muted:'#a2a2ad', pink:'#e83e83', purple:'#8b5cf6' };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'feed'|'search'|'create'|'inbox'|'profile'>('feed');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [signUp, setSignUp] = useState(false);
  const [posts, setPosts] = useState<Post[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [caption, setCaption] = useState('');
  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState<Profile[]>([]);
  const [comments, setComments] = useState<Record<string,string>>({});

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session) { loadProfile(); loadFeed(); } }, [session]);

  async function loadProfile() {
    if (!session) return;
    const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    setProfile(data as Profile | null);
  }

  async function loadFeed() {
    const { data, error } = await supabase.from('posts')
      .select('id,user_id,caption,media_url,created_at,profiles!posts_user_id_fkey(id,username,full_name,avatar_url,bio),likes(user_id)')
      .order('created_at', { ascending: false }).limit(50);
    if (error) { Alert.alert('Feed', error.message); return; }
    setPosts((data || []) as unknown as Post[]);
  }

  async function authenticate() {
    if (!email.trim() || password.length < 6) return Alert.alert('Atenção', 'Informe e-mail e senha com pelo menos 6 caracteres.');
    if (signUp) {
      if (!username.trim()) return Alert.alert('Atenção', 'Escolha um nome de usuário.');
      const { error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username: username.trim().toLowerCase() } } });
      if (error) Alert.alert('Cadastro', error.message);
      else Alert.alert('Cadastro enviado', 'Se a confirmação de e-mail estiver ativada, confirme seu endereço para entrar.');
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) Alert.alert('Login', error.message);
    }
  }

  async function chooseMedia() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return Alert.alert('Permissão necessária', 'Autorize o acesso à galeria.');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images','videos'], quality: 0.85 });
    if (!result.canceled) setMediaUri(result.assets[0].uri);
  }

  async function publish() {
    if (!session || !mediaUri) return Alert.alert('Publicação', 'Escolha uma foto ou vídeo primeiro.');
    try {
      const response = await fetch(mediaUri);
      const blob = await response.blob();
      const ext = mediaUri.split('.').pop()?.split('?')[0] || 'jpg';
      const path = `${session.user.id}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('post-media').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
      if (uploadError) throw uploadError;
      const { data: publicData } = supabase.storage.from('post-media').getPublicUrl(path);
      const { error } = await supabase.from('posts').insert({ user_id: session.user.id, caption: caption.trim(), media_url: publicData.publicUrl });
      if (error) throw error;
      setCaption(''); setMediaUri(null); setTab('feed'); await loadFeed();
      Alert.alert('Pronto!', 'Sua publicação foi criada.');
    } catch (e: any) { Alert.alert('Erro ao publicar', e.message || 'Tente novamente.'); }
  }

  async function toggleLike(post: Post) {
    if (!session) return;
    const liked = post.likes?.some(x => x.user_id === session.user.id);
    const result = liked
      ? await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', session.user.id)
      : await supabase.from('likes').insert({ post_id: post.id, user_id: session.user.id });
    if (result.error) Alert.alert('Curtida', result.error.message);
    else loadFeed();
  }

  async function addComment(postId: string) {
    if (!session || !comments[postId]?.trim()) return;
    const { error } = await supabase.from('comments').insert({ post_id: postId, user_id: session.user.id, body: comments[postId].trim() });
    if (error) Alert.alert('Comentário', error.message);
    else { setComments(v => ({ ...v, [postId]: '' })); Alert.alert('Comentário', 'Comentário enviado.'); }
  }

  async function findPeople() {
    if (!search.trim()) return setPeople([]);
    const { data, error } = await supabase.from('profiles').select('*').ilike('username', `%${search.trim()}%`).limit(30);
    if (error) Alert.alert('Pesquisa', error.message); else setPeople((data || []) as Profile[]);
  }

  async function follow(userId: string) {
    if (!session) return;
    const { data: existing } = await supabase.from('follows').select('follower_id').eq('follower_id', session.user.id).eq('following_id', userId).maybeSingle();
    const result = existing
      ? await supabase.from('follows').delete().eq('follower_id', session.user.id).eq('following_id', userId)
      : await supabase.from('follows').insert({ follower_id: session.user.id, following_id: userId });
    if (result.error) Alert.alert('Seguir', result.error.message);
    else Alert.alert('Instagram X', existing ? 'Você deixou de seguir.' : 'Agora você está seguindo.');
  }

  if (loading) return <SafeAreaView style={s.center}><ActivityIndicator color={C.pink} size="large" /></SafeAreaView>;

  if (!session) return (
    <SafeAreaView style={s.safe}><StatusBar style="light" /><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.auth}>
      <Text style={s.logo}>Instagram <Text style={{color:C.pink}}>X</Text></Text>
      <Text style={s.subtitle}>Conecte-se com o mundo.</Text>
      {signUp && <TextInput style={s.input} placeholder="Nome de usuário" placeholderTextColor={C.muted} autoCapitalize="none" value={username} onChangeText={setUsername} />}
      <TextInput style={s.input} placeholder="E-mail" placeholderTextColor={C.muted} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={s.input} placeholder="Senha (mínimo 6 caracteres)" placeholderTextColor={C.muted} secureTextEntry value={password} onChangeText={setPassword} />
      <TouchableOpacity style={s.primary} onPress={authenticate}><Text style={s.primaryText}>{signUp ? 'Criar conta' : 'Entrar'}</Text></TouchableOpacity>
      <TouchableOpacity onPress={() => setSignUp(!signUp)}><Text style={s.switch}>{signUp ? 'Já tem conta? Entrar' : 'Não tem conta? Criar uma'}</Text></TouchableOpacity>
    </KeyboardAvoidingView></SafeAreaView>
  );

  return <SafeAreaView style={s.safe}><StatusBar style="light" />
    <View style={s.header}><Text style={s.logoSmall}>Instagram <Text style={{color:C.pink}}>X</Text></Text><TouchableOpacity onPress={() => setTab('inbox')}><Text style={s.headerIcon}>✉</Text></TouchableOpacity></View>
    {tab === 'feed' && <FlatList data={posts} keyExtractor={p=>p.id} refreshing={false} onRefresh={loadFeed} ListEmptyComponent={<Text style={s.empty}>Ainda não há publicações. Seja o primeiro a postar!</Text>} renderItem={({item})=><View style={s.post}>
      <View style={s.postHead}><View style={s.avatar}><Text style={s.avatarText}>{item.profiles?.username?.[0]?.toUpperCase() || '?'}</Text></View><View style={{flex:1}}><Text style={s.username}>{item.profiles?.username || 'usuário'}</Text><Text style={s.muted}>{new Date(item.created_at).toLocaleString()}</Text></View><Text style={s.muted}>•••</Text></View>
      <Image source={{uri:item.media_url}} style={s.postImage} />
      <View style={s.postBody}><View style={s.actions}><TouchableOpacity onPress={()=>toggleLike(item)}><Text style={[s.action,{color:item.likes?.some(x=>x.user_id===session.user.id)?C.pink:C.text}]}>♥</Text></TouchableOpacity><Text style={s.action}>▢</Text><Text style={s.action}>➤</Text></View><Text style={s.username}>{item.likes?.length || 0} curtidas</Text>{!!item.caption && <Text style={s.caption}><Text style={s.username}>{item.profiles?.username} </Text>{item.caption}</Text>}
      <View style={s.commentRow}><TextInput style={s.commentInput} placeholder="Adicione um comentário..." placeholderTextColor={C.muted} value={comments[item.id] || ''} onChangeText={v=>setComments(x=>({...x,[item.id]:v}))}/><TouchableOpacity onPress={()=>addComment(item.id)}><Text style={s.postButton}>Enviar</Text></TouchableOpacity></View></View>
    </View>} />}
    {tab === 'search' && <View style={s.screen}><Text style={s.section}>Pesquisar pessoas</Text><View style={s.searchRow}><TextInput style={[s.input,{flex:1,marginBottom:0}]} placeholder="@nome de usuário" placeholderTextColor={C.muted} value={search} onChangeText={setSearch} onSubmitEditing={findPeople}/><TouchableOpacity style={s.primarySmall} onPress={findPeople}><Text style={s.primaryText}>Buscar</Text></TouchableOpacity></View>{people.map(p=><View key={p.id} style={s.person}><Text style={s.username}>@{p.username}</Text><TouchableOpacity onPress={()=>follow(p.id)}><Text style={s.postButton}>Seguir / deixar de seguir</Text></TouchableOpacity></View>)}</View>}
    {tab === 'create' && <ScrollView style={s.screen}><Text style={s.section}>Nova publicação</Text><TouchableOpacity style={s.mediaPicker} onPress={chooseMedia}><Text style={s.mediaText}>{mediaUri ? 'Trocar foto/vídeo' : '＋ Escolher foto ou vídeo'}</Text></TouchableOpacity>{mediaUri && <Image source={{uri:mediaUri}} style={s.preview}/>}<TextInput style={[s.input,{height:100,textAlignVertical:'top'}]} multiline placeholder="Escreva uma legenda..." placeholderTextColor={C.muted} value={caption} onChangeText={setCaption}/><TouchableOpacity style={s.primary} onPress={publish}><Text style={s.primaryText}>Compartilhar</Text></TouchableOpacity></ScrollView>}
    {tab === 'inbox' && <View style={s.screen}><Text style={s.section}>Direct</Text><Text style={s.empty}>Mensagens diretas: módulo preparado para a próxima etapa de implementação.</Text></View>}
    {tab === 'profile' && <ScrollView style={s.screen}><View style={s.profileTop}><View style={s.bigAvatar}><Text style={s.avatarText}>{profile?.username?.[0]?.toUpperCase() || '?'}</Text></View><View><Text style={s.username}>@{profile?.username || session.user.email}</Text><Text style={s.muted}>{profile?.full_name || ''}</Text></View></View><Text style={s.caption}>{profile?.bio || 'Bem-vindo ao Instagram X!'}</Text><TouchableOpacity style={s.secondary} onPress={()=>supabase.auth.signOut()}><Text style={s.primaryText}>Sair da conta</Text></TouchableOpacity><Text style={s.section}>Suas publicações</Text><View style={s.grid}>{posts.filter(p=>p.user_id===session.user.id).map(p=><Image key={p.id} source={{uri:p.media_url}} style={s.gridImage}/>)}</View></ScrollView>}
    <View style={s.nav}>{(['feed','search','create','inbox','profile'] as const).map((v,i)=><TouchableOpacity key={v} style={s.navItem} onPress={()=>setTab(v)}><Text style={[s.navIcon,tab===v&&{color:C.pink}]}>{['⌂','⌕','＋','✉','◎'][i]}</Text><Text style={[s.navLabel,tab===v&&{color:C.pink}]}>{['Início','Buscar','Criar','Direct','Perfil'][i]}</Text></TouchableOpacity>)}</View>
  </SafeAreaView>;
}

const s = StyleSheet.create({
 safe:{flex:1,backgroundColor:C.bg},center:{flex:1,backgroundColor:C.bg,alignItems:'center',justifyContent:'center'},auth:{flex:1,justifyContent:'center',padding:26},logo:{fontSize:38,fontWeight:'900',color:C.text,textAlign:'center',fontStyle:'italic'},subtitle:{color:C.muted,textAlign:'center',marginBottom:35,marginTop:8},input:{backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:12,padding:14,color:C.text,marginBottom:12},primary:{backgroundColor:C.pink,padding:15,borderRadius:12,alignItems:'center',marginTop:5},primarySmall:{backgroundColor:C.pink,padding:13,borderRadius:10,marginLeft:8},primaryText:{color:'white',fontWeight:'800'},switch:{color:'#dca0c2',textAlign:'center',marginTop:22},header:{height:54,borderBottomColor:C.line,borderBottomWidth:1,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16},logoSmall:{fontSize:24,fontWeight:'900',fontStyle:'italic',color:C.text},headerIcon:{fontSize:25,color:C.text},post:{borderBottomWidth:1,borderBottomColor:C.line,paddingBottom:10},postHead:{flexDirection:'row',alignItems:'center',padding:12,gap:10},avatar:{width:38,height:38,borderRadius:20,backgroundColor:C.purple,alignItems:'center',justifyContent:'center'},avatarText:{color:'white',fontWeight:'800',fontSize:17},username:{color:C.text,fontWeight:'800'},muted:{color:C.muted,fontSize:11,marginTop:3},postImage:{width:'100%',height:360,backgroundColor:C.panel},postBody:{paddingHorizontal:13,paddingTop:8},actions:{flexDirection:'row',gap:18,marginBottom:7},action:{fontSize:25,color:C.text},caption:{color:C.text,marginTop:6,lineHeight:20},commentRow:{flexDirection:'row',alignItems:'center',borderTopColor:C.line,borderTopWidth:1,marginTop:10,paddingTop:5},commentInput:{flex:1,color:C.text,paddingVertical:8},postButton:{color:'#e879ad',fontWeight:'800',fontSize:12},nav:{height:62,borderTopColor:C.line,borderTopWidth:1,flexDirection:'row',backgroundColor:C.bg},navItem:{flex:1,alignItems:'center',justifyContent:'center'},navIcon:{fontSize:23,color:C.text},navLabel:{fontSize:9,color:C.muted},screen:{flex:1,padding:16},section:{fontSize:21,fontWeight:'900',color:C.text,marginBottom:16},empty:{color:C.muted,textAlign:'center',marginTop:45,lineHeight:22},searchRow:{flexDirection:'row',alignItems:'center'},person:{paddingVertical:15,borderBottomColor:C.line,borderBottomWidth:1,flexDirection:'row',justifyContent:'space-between'},mediaPicker:{height:180,borderWidth:1,borderColor:C.line,borderStyle:'dashed',borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:C.panel},mediaText:{color:C.text,fontWeight:'800'},preview:{width:'100%',height:260,resizeMode:'contain',marginVertical:12},profileTop:{flexDirection:'row',alignItems:'center',gap:18,marginBottom:20},bigAvatar:{width:80,height:80,borderRadius:45,backgroundColor:C.purple,alignItems:'center',justifyContent:'center'},secondary:{backgroundColor:C.panel,padding:13,borderRadius:10,alignItems:'center',marginVertical:18},grid:{flexDirection:'row',flexWrap:'wrap',gap:3},gridImage:{width:'32%',height:115,backgroundColor:C.panel}
});
