import type { Metadata } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import Script from "next/script";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "VND payouts",
    template: "%s · VND payouts",
  },
  description: "VND payout desk.",
  robots: { index: false, follow: false },
};

const stripExtensionAttrs = `(function(){
  var pattern=/^(?:bis_|__processed_)/;
  function clean(node){
    if(!node||node.nodeType!==1||!node.attributes)return;
    for(var i=node.attributes.length-1;i>=0;i--){
      if(pattern.test(node.attributes[i].name))node.removeAttribute(node.attributes[i].name);
    }
  }
  function cleanTree(node){
    clean(node);
    if(!node.getElementsByTagName)return;
    var list=node.getElementsByTagName("*");
    for(var i=0;i<list.length;i++)clean(list[i]);
  }
  cleanTree(document.documentElement);
  var observer=new MutationObserver(function(records){
    for(var i=0;i<records.length;i++){
      var record=records[i];
      if(record.type==="attributes")clean(record.target);
      var added=record.addedNodes;
      if(!added)continue;
      for(var j=0;j<added.length;j++)cleanTree(added[j]);
    }
  });
  observer.observe(document.documentElement,{attributes:true,subtree:true,childList:true});
  function stop(){cleanTree(document.documentElement);observer.disconnect();}
  function later(){setTimeout(stop,1500);}
  if(document.readyState==="complete")later();
  else addEventListener("load",later,{once:true});
})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${geist.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="relative min-h-full bg-background font-sans text-foreground"
      >
        <Script id="strip-extension-attrs" strategy="beforeInteractive">
          {stripExtensionAttrs}
        </Script>
        <ThemeProvider>
          <a href="#content" className="sr-only">
            Skip to content
          </a>
          <div className="blueprint-grid" aria-hidden="true" />
          <div className="relative z-10 flex min-h-full flex-col">
            <SiteHeader />
            <main id="content" className="w-full flex-1">
              {children}
            </main>
            <SiteFooter />
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
