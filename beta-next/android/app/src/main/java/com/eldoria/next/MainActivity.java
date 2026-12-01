package com.eldoria.next;
import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.widget.*;
import android.view.View;
public class MainActivity extends Activity {
 private static final String HOME="https://eldoria-beta-next.jorgepereiragha.workers.dev/";
 private static final String HOST="eldoria-beta-next.jorgepereiragha.workers.dev";
 private WebView web;
 private LinearLayout root;
 private TextView message;
 private Button retry;
 private boolean failed=false;
 private boolean safe(Uri u){return "https".equalsIgnoreCase(u.getScheme())&&HOST.equalsIgnoreCase(u.getHost())&&(u.getPort()==-1||u.getPort()==443)&&u.getUserInfo()==null;}
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(Color.rgb(21,25,24));setContentView(root);
  message=new TextView(this);message.setTextColor(Color.WHITE);message.setPadding(24,24,24,24);message.setVisibility(View.GONE);root.addView(message);
  retry=new Button(this);retry.setText("Reconectar");retry.setVisibility(View.GONE);root.addView(retry);
  web=new WebView(this);root.addView(web,new LinearLayout.LayoutParams(-1,0,1));
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
  CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){Uri u=r.getUrl();if(safe(u)&&!"/download-android".equals(u.getPath()))return false;if(r.isForMainFrame()&&safe(u)&&"/download-android".equals(u.getPath())){try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){} }return true;}
   @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){failed=false;message.setVisibility(View.GONE);}
   @Override public void onPageFinished(WebView v,String url){
    if(failed||!safe(Uri.parse(url)))return;
    v.evaluateJavascript("(function(){return document.title.includes('Clash of Eldoria') && !!document.getElementById('register') && !!document.getElementById('game') && !!document.getElementById('map');})()", value->{
     if(!failed&&"true".equals(value)){message.setText("Clash of Eldoria • conectado");message.setContentDescription("Clash of Eldoria conectado");message.setTextSize(12);message.setPadding(12,6,12,6);message.setVisibility(View.VISIBLE);}
    });
   }
   @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame())error();}
   @Override public void onReceivedHttpError(WebView v,WebResourceRequest r,WebResourceResponse e){if(r.isForMainFrame())error();}
  });
  retry.setOnClickListener(v->{message.setVisibility(View.GONE);retry.setVisibility(View.GONE);web.setVisibility(View.VISIBLE);web.loadUrl(HOME);});
  web.loadUrl(HOME);
 }
 private void error(){failed=true;web.setVisibility(View.GONE);message.setText("Servidor indisponível. Verifique a conexão.");message.setVisibility(View.VISIBLE);retry.setVisibility(View.VISIBLE);}
 @Override protected void onPause(){CookieManager.getInstance().flush();super.onPause();}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
}
