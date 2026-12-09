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
    record Style(String id,String label,String rhythm){}
    record Progression(String id,String label,String[] chords){}
    public static void main(String[] args) throws Exception {
        Locale.setDefault(Locale.ENGLISH);
        Path out=Path.of(args[0]);Files.createDirectories(out);
        var provider=SharedRdbInstanceProvider.getDefault();
        if(provider==null)throw new IllegalStateException("Rhythm database provider unavailable");
        var db=provider.get();
        System.out.println("Available rhythms: "+db.toStatsString());
        var available=db.getRhythms(TimeSignature.FOUR_FOUR);
        var styles=new ArrayList<Style>();
        var preferred=List.of(new Style("pop","Cool 8-beat","Cool8Beat.S737.sst-ID"),new Style("bossa","Bossa nova","BossaNova2.S469.prs-ID"),new Style("rock","Blues rock","BluesRock.S524.sst-ID"));
        for(var s:preferred){
            var found=db.getRhythm(s.rhythm());
            if(found==null){
                String query=s.id().equals("bossa")?"bossa":s.id().equals("rock")?"rock":"8beat";
                found=available.stream().filter(r->(r.name()+" "+r.rhythmUniqueId()).toLowerCase(Locale.ROOT).replace(" ","").contains(query)).findFirst().orElse(null);
            }
            if(found!=null)styles.add(new Style(s.id(),found.name(),found.rhythmUniqueId()));
        }
        if(styles.isEmpty()){
            int index=0;
            for(var r:available){
                if(r.rvInfos().size()<2)continue;
                styles.add(new Style("style-"+(++index),r.name(),r.rhythmUniqueId()));
                if(index==3)break;
            }
        }
        System.out.println("Selected rhythms: "+styles);
        var progs=List.of(new Progression("major","I V vi IV",new String[]{"C","G","Am","F"}),
                new Progression("minor","i VI III VII",new String[]{"Cm","Ab","Eb","Bb"}));
        var entries=new ArrayList<String>();
        for(var style:styles)for(var prog:progs){
            String id=style.id()+"-"+prog.id();
            Path file=out.resolve(id+".mid");
            try {
                var song=SongFactory.getDefault().createEmptySong(id,8,"A",TimeSignature.FOUR_FOUR,null);
                var cls=song.getChordLeadSheet();var ss=song.getSongStructure();var f=CLI_Factory.getDefault();
                for(int b=0;b<8;b++)cls.addItem(f.createChordSymbol(prog.chords()[b%4],b,0));
                var part=ss.getSongPart(0);var rhythm=db.getRhythmInstance(style.rhythm());
                ss.setSongPartsRhythm(List.of(part),rhythm,null);
                part=ss.getSongPart(0);
                var second=part.getCopy(null,8,8,part.getParentSection());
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
                entries.add(String.format("{\"id\":\"%s\",\"label\":\"%s / %s\",\"file\":\"%s.mid\",\"key\":\"C\",\"mode\":\"%s\",\"bpm\":100,\"bars\":16}",id,style.label().replaceAll("[^a-zA-Z0-9 ._/-]", ""),prog.label(),id,prog.id()));
                System.out.println("Generated "+id+" with "+count+" pitched notes");
            }catch(Exception e){Files.deleteIfExists(file);System.err.println(id+": "+e);e.printStackTrace();}
        }
        Files.writeString(out.resolve("catalog.json"),"["+String.join(",",entries)+"]");
        if(entries.isEmpty())throw new IllegalStateException("No JJazzLab tracks generated");
        System.exit(0);
    }
}
