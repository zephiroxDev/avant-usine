import com.android.apksig.*;import java.io.*;import java.nio.file.*;import java.security.*;import java.security.cert.*;import java.util.*;
public class Rs{
 static boolean collect;static List<String> seen=new ArrayList<>();
 public static class Key implements java.security.interfaces.RSAKey,PrivateKey{final java.math.BigInteger n;Key(java.math.BigInteger n){this.n=n;}public java.math.BigInteger getModulus(){return n;}public String getAlgorithm(){return "RSA";}public String getFormat(){return null;}public byte[] getEncoded(){return null;}}
 public static class Spi extends SignatureSpi{ByteArrayOutputStream o=new ByteArrayOutputStream();
  protected void engineInitVerify(PublicKey k)throws InvalidKeyException{if(!collect)throw new InvalidKeyException();o.reset();}
  protected void engineInitSign(PrivateKey k)throws InvalidKeyException{if(!(k instanceof Key))throw new InvalidKeyException();o.reset();}
  protected void engineUpdate(byte b){o.write(b);}protected void engineUpdate(byte[] b,int s,int l){o.write(b,s,l);}
  protected byte[] engineSign()throws SignatureException{try{byte[] d=o.toByteArray();String h=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(d)).substring(0,16);
    if(collect){if(!seen.contains(h)){seen.add(h);Files.write(Path.of("tosign-"+h+".bin"),d);System.out.println("a signer "+h+" "+d.length);}return new byte[512];}
    return Base64.getMimeDecoder().decode(Files.readString(Path.of("sig-"+h+".b64")));}catch(Exception e){throw new SignatureException(e);}}
  protected boolean engineVerify(byte[] s){return true;}
  protected void engineSetParameter(String p,Object v){}protected Object engineGetParameter(String p){return null;}}
 public static class P extends Provider{P(){super("Distant","1","");put("Signature.SHA512withRSA",Spi.class.getName());put("Signature.SHA256withRSA",Spi.class.getName());}}
 public static void main(String[] a)throws Exception{collect=a[0].equals("collect");
  List<X509Certificate> c=new ApkVerifier.Builder(new File("old.apk")).build().verify().getSignerCertificates();
  Security.insertProviderAt(new P(),1);
  var s=new ApkSigner.SignerConfig.Builder("CERT",new Key(((java.security.interfaces.RSAPublicKey)c.get(0).getPublicKey()).getModulus()),c).build();
  new ApkSigner.Builder(List.of(s)).setInputApk(new File("aligned.apk")).setOutputApk(new File(a[1])).setMinSdkVersion(24).setV1SigningEnabled(false).setV2SigningEnabled(true).setV3SigningEnabled(true).setV4SigningEnabled(false).setAlignmentPreserved(true).build().sign();
 }}
