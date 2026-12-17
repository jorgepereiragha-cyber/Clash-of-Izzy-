package com.izzy.game;
import android.app.Activity;import android.os.Bundle;import android.webkit.*;
import android.widget.*;import android.view.*;import android.graphics.Color;
public class MainActivity extends Activity{
 private WebView w; private FrameLayout root; private TextView splash;
 protected void onCreate(Bundle b){super.onCreate(b);
  root=new FrameLayout(this);root.setBackgroundColor(Color.rgb(11,5,3));
  w=new WebView(this);
  WebSettings s=w.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
  s.setCacheMode(WebSettings.LOAD_DEFAULT);
  splash=new TextView(this);splash.setText("IZZY\nCarregando o mundo...");
  splash.setTextColor(Color.rgb(242,198,94));splash.setTextSize(30);splash.setGravity(Gravity.CENTER);
  root.addView(w,new FrameLayout.LayoutParams(-1,-1));
  root.addView(splash,new FrameLayout.LayoutParams(-1,-1));
  w.setWebViewClient(new WebViewClient(){
   public void onPageFinished(WebView v,String u){splash.setVisibility(View.GONE);}
   public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){
    if(r.isForMainFrame()){splash.setVisibility(View.VISIBLE);
     splash.setText("IZZY\nSem conexao.\nToque para tentar de novo.");}}
  });
  splash.setOnClickListener(new View.OnClickListener(){public void onClick(View v){splash.setText("IZZY\nCarregando o mundo...");w.reload();}});
  w.setWebChromeClient(new WebChromeClient());
  setContentView(root);w.loadUrl("https://clash-of-izzy.jorgepereiragha.workers.dev/jogar");}
 public void onBackPressed(){if(w.canGoBack())w.goBack();else super.onBackPressed();}
}
