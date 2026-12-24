import React,{useState} from 'react';
import {Linking,ScrollView,StyleSheet,View} from 'react-native';
import {AppPressable as Pressable,AppText as Text} from './AccessibleText';
import {PRIVACY_POLICY} from '../privacy/privacyPolicy';

export function PrivacyPolicyScreen({onBack}:{onBack:()=>void}){
  const [linkError,setLinkError]=useState(false);
  const openContact=()=>{
    setLinkError(false);
    void Linking.openURL(PRIVACY_POLICY.contactUrl).catch(()=>setLinkError(true));
  };
  return <View style={styles.root}>
    <View style={styles.header}><Pressable accessibilityRole="button" onPress={onBack}
      style={({pressed})=>[styles.button,pressed&&styles.dim]}><Text style={styles.buttonText}>Back to settings</Text></Pressable></View>
    <ScrollView contentContainerStyle={styles.page}>
      <Text accessibilityRole="header" style={styles.title}>{PRIVACY_POLICY.title}</Text>
      <Text style={styles.detail}>Effective {PRIVACY_POLICY.effectiveDate}</Text>
      <Text style={styles.text}>{PRIVACY_POLICY.introduction}</Text>
      {PRIVACY_POLICY.sections.map(section=><View key={section.title} style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>{section.title}</Text>
        {section.paragraphs.map(paragraph=><Text key={paragraph} selectable style={styles.text}>{paragraph}</Text>)}
      </View>)}
      <Text selectable style={styles.text}>{PRIVACY_POLICY.contactUrl}</Text>
      <Pressable accessibilityRole="link" accessibilityHint="Opens the AI Engineer Hub contact page in your browser" onPress={openContact}
        style={({pressed})=>[styles.button,pressed&&styles.dim]}><Text style={styles.buttonText}>Contact AI Engineer Hub</Text></Pressable>
      {linkError&&<Text accessibilityRole="alert" style={styles.text}>The browser could not open. You can copy the address above and open it yourself.</Text>}
    </ScrollView>
  </View>;
}

const styles=StyleSheet.create({
  root:{flex:1,backgroundColor:'#102c30'},header:{paddingHorizontal:24,paddingTop:12,paddingBottom:8,alignItems:'flex-start'},
  page:{padding:24,paddingTop:12,paddingBottom:48,gap:16,width:'100%',maxWidth:800,alignSelf:'center'},
  section:{gap:10},title:{fontSize:26,lineHeight:34,color:'#d8edb7',fontWeight:'700'},
  heading:{fontSize:20,lineHeight:27,color:'#d8edb7',fontWeight:'600',marginTop:8},
  text:{fontSize:16,lineHeight:24,color:'#e5eed9'},detail:{fontSize:14,lineHeight:21,color:'#b7cec5'},
  button:{minHeight:48,minWidth:48,paddingHorizontal:16,paddingVertical:12,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:'#829e79',borderRadius:12,backgroundColor:'#244b4d'},
  buttonText:{fontSize:16,lineHeight:23,color:'#e5eed9'},dim:{opacity:.5},
});
