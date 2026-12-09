import java.io.File;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.Future;
import javax.sound.midi.*;
import org.jjazz.chordleadsheet.spi.item.CLI_Factory;
import org.jjazz.harmony.api.TimeSignature;
import org.jjazz.midimix.spi.MidiMixManager;
import org.jjazz.musiccontrol.api.SongMidiExporter;
import org.jjazz.outputsynth.spi.OutputSynthManager;
import org.jjazz.rhythmdatabase.api.*;
import org.jjazz.rhythmdatabase.spi.SharedRdbInstanceProvider;
import org.jjazz.rhythmparametersimpl.api.RP_SYS_Variation;
import org.jjazz.song.spi.SongFactory;
import org.openide.util.NbPreferences;
import org.openide.util.lookup.ServiceProvider;

public class GenerateBacking {
    // Toolkit 5.2.1 API, based on the upstream ToolkitDemoApp example.
    @ServiceProvider(service=SharedRdbInstanceProvider.class)
    public static class Database implements SharedRdbInstanceProvider {
        private DefaultRhythmDatabaseImpl db;
        public Future<?> initialize() {
            db=new DefaultRhythmDatabaseImpl(NbPreferences.forModule(getClass()));
            db.addRhythmsFromRhythmProviders(false,false,false);
            return null;
        }
        public boolean isInitialized(){return db!=null;}
        public RhythmDatabase get(){if(db==null)initialize();return db;}
        private boolean refresh;
        public void markForStartupRefresh(boolean b){refresh=b;}
        public boolean isMarkedForStartupRefresh(){return refresh;}
    }
    record Style(String genre,String label,String rhythm){}
    record Progression(String id,String label,String[] chords){}
    record Genre(String name,String pattern,List<Progression> progressions){}
    static Progression p(String id,String label,String... chords){return new Progression(id,label,chords);}
    static String safe(String s){return s.replaceAll("[^a-zA-Z0-9 ._/-]", "");}
    public static void main(String[] args) throws Exception {
        Locale.setDefault(Locale.ENGLISH);
        Path out=Path.of(args[0]);Files.createDirectories(out);
        var provider=SharedRdbInstanceProvider.getDefault();
        if(provider==null)throw new IllegalStateException("Rhythm database provider unavailable");
        var db=provider.get();
        System.out.println("Available rhythms: "+db.toStatsString());
        var available=db.getRhythms(TimeSignature.FOUR_FOUR);
        var pop=p("pop","I - V - vi - IV","C","G","Am","F");
        var minor=p("minor","i - VI - III - VII","Cm","Ab","Eb","Bb");
        var classic=p("classic","I - IV - V - I","C","F","G","C");
        var vamp=p("vamp","i - iv","Cm","Fm");
        var blues=p("blues12","12-bar blues (I7 IV7 V7)","C7","C7","C7","C7","F7","F7","C7","C7","G7","F7","C7","G7");
        var quick=p("quick12","12-bar quick-change blues","C7","F7","C7","C7","F7","F7","C7","C7","G7","F7","C7","G7");
        var minorBlues=p("minor12","12-bar minor blues","Cm7","Cm7","Cm7","Cm7","Fm7","Fm7","Cm7","Cm7","Ab7","G7","Cm7","G7");
        var jazz=p("251","ii7 - V7 - Imaj7","Dm7","G7","Cmaj7","Cmaj7");
        var turnaround=p("1625","Imaj7 - vi7 - ii7 - V7","Cmaj7","Am7","Dm7","G7");
        var jazzMinor=p("minor251","ii half-diminished - V7 - i","Dm7b5","G7","Cm7","Cm7");
        var funk=p("funkvamp","i7 - IV7 (Dorian vamp)","Cm7","Cm7","F7","F7");
        var latin=p("latin","i - iv - V7 - i","Cm","Fm","G7","Cm");
        var genres=List.of(
            new Genre("Blues","blues|shuffle|boogie",List.of(blues,quick,minorBlues)),
            new Genre("Jazz","jjswing|swing|jazz|bebop",List.of(jazz,turnaround,jazzMinor)),
            new Genre("Rock","rock|metal",List.of(pop,minor,classic)),
            new Genre("Pop","8beat|16beat|pop",List.of(pop,minor,classic)),
            new Genre("Latin / Bossa","bossa|samba|latin|salsa|rumba|mambo|cha.?cha",List.of(jazz,latin,minor)),
            new Genre("Funk / Soul","funk|soul|r&b|rnb|disco",List.of(funk,vamp,turnaround)),
            new Genre("Ballad","ballad|slow|acoustic",List.of(pop,minor,jazz)));
        var entries=new ArrayList<String>();
        for(var genre:genres){
          var styles=available.stream().filter(r->r.rvInfos().size()>=2)
             .filter(r->(r.name()+" "+r.rhythmUniqueId()).toLowerCase(Locale.ROOT).matches(".*("+genre.pattern()+").*"))
             .sorted(Comparator.comparing(r->r.rhythmUniqueId())).limit(3).toList();
          System.out.println("Genre "+genre.name()+": "+styles);
          for(var prog:genre.progressions()){
            int number=0;
            for(var style:styles)for(int take=0;take<2;take++){
            String id=genre.name().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+","-")+"-"+prog.id()+"-"+(number+1);
            Path file=out.resolve(id+".mid");
            try {
                int sectionBars=prog.chords().length==12?12:8;
                var song=SongFactory.getDefault().createEmptySong(id,sectionBars,"A",TimeSignature.FOUR_FOUR,null);
                var cls=song.getChordLeadSheet();var ss=song.getSongStructure();var f=CLI_Factory.getDefault();
                for(int b=0;b<sectionBars;b++)cls.addItem(f.createChordSymbol(prog.chords()[b%prog.chords().length],b,0));
                var part=ss.getSongPart(0);var rhythm=db.getRhythmInstance(style.rhythmUniqueId());
                ss.setSongPartsRhythm(List.of(part),rhythm,null);
                part=ss.getSongPart(0);
                var firstVariation=RP_SYS_Variation.getVariationRp(part.getRhythm());
                if(take==1){if(firstVariation==null)continue;String initial=part.getRPValue(firstVariation),alternate=firstVariation.getNextValue(initial);if(Objects.equals(initial,alternate))continue;ss.setRhythmParameterValue(part,firstVariation,alternate);}
                var second=part.getCopy(null,sectionBars,sectionBars,part.getParentSection());
                ss.addSongParts(List.of(second));
                var variation=RP_SYS_Variation.getVariationRp(second.getRhythm());
                if(variation!=null)ss.setRhythmParameterValue(second,variation,variation.getNextValue(second.getRPValue(variation)));
                song.setTempo(100);
                var mix=MidiMixManager.getDefault().createMix(song);
                OutputSynthManager.getDefault().getDefaultOutputSynth().fixInstruments(mix,true);
                if(!SongMidiExporter.songToMidiFile(song,mix,file.toFile(),null))throw new IllegalStateException("Export failed");
                var seq=MidiSystem.getSequence(file.toFile());int count=0;
                for(var track:seq.getTracks())for(int i=0;i<track.size();i++)if(track.get(i).getMessage() instanceof ShortMessage m && m.getCommand()==ShortMessage.NOTE_ON && m.getData2()>0 && m.getChannel()!=9)count++;
                if(count<20)throw new IllegalStateException("Too few pitched MIDI notes");
                number++;
                entries.add(String.format("{\"id\":\"%s\",\"label\":\"%s\",\"file\":\"%s.mid\",\"key\":\"C\",\"genre\":\"%s\",\"progression\":\"%s\",\"progressionId\":\"%s\",\"track\":%d,\"bpm\":100,\"bars\":%d,\"chords\":[\"%s\"]}",id,safe(style.name())+" / take "+(take+1),id,genre.name(),prog.label(),prog.id(),number,sectionBars*2,String.join("\",\"",prog.chords())));
                System.out.println("Generated "+id+" with "+count+" pitched notes");
            }catch(Exception e){Files.deleteIfExists(file);System.err.println(id+": "+e);e.printStackTrace();}
        }
          }
        }
        Files.writeString(out.resolve("catalog.json"),"["+String.join(",",entries)+"]");
        if(entries.isEmpty())throw new IllegalStateException("No JJazzLab tracks generated");
        System.exit(0);
    }
}
