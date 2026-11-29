import java.nio.channels.Selector;
import java.nio.channels.ServerSocketChannel;
import java.net.InetAddress;
import java.net.InetSocketAddress;
public class LoopbackProbe {public static void main(String[] args) throws Exception {try(Selector selector=Selector.open();ServerSocketChannel server=ServerSocketChannel.open()){server.bind(new InetSocketAddress(InetAddress.getLoopbackAddress(),0));System.out.println("OK selector + loopback: "+server.getLocalAddress());}}}
