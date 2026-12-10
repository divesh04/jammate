"""Fetch only pinned public model/baseline assets, with SHA256 checks."""
import hashlib,pathlib,urllib.request
root=pathlib.Path(__file__).resolve().parent
model_sha='2d498f82b61c71898edf0e8dd661b99076676c8b'
app_sha='f75e8c92b52591c3036fe3ebbaaf48a453a2bbaa'
assets={
 'strum-model/model.json':(f'https://raw.githubusercontent.com/spotify/basic-pitch-ts/{model_sha}/model/model.json','1ed1aaee3409ec1dc098c8b01f430c0911f6fe9412e7af8086750f9e8f302f68',False),
 'strum-model/group1-shard1of1.bin':(f'https://raw.githubusercontent.com/spotify/basic-pitch-ts/{model_sha}/model/group1-shard1of1.bin','b142a95737a52e1e412d5f92e73d8bb80dfe8d04941acc0702f11f4524fb377c',False),
}
for name,digest in {
 'app.js':'6031ad383ae6d33be7a43845780e0a88eb9f8f77803ff755c5c844cd5d3c49d5',
 'rhythm.js':'1c7dad12997b0c379ec68c7f3519576321e2b87978236a8542a5c351c704d794',
 'tracker.js':'6b77395a701c7786e5c831db4c44c8d88a3e63f48dd922cddbfc040dac0b2a43',
 'grooves.js':'8fef3bd25538420c1550ab3e3b519363e8d96e1b17fd6cafd21267fa6f5738fe',
}.items():assets['strum-production/'+name]=(f'https://raw.githubusercontent.com/divesh04/jammate/{app_sha}/{name}',digest,True)
for relative,(url,digest,normalize) in assets.items():
    data=urllib.request.urlopen(url,timeout=30).read()
    if normalize:data=(data.decode().rstrip()+'\n').encode()
    assert hashlib.sha256(data).hexdigest()==digest,relative
    target=root/relative;target.parent.mkdir(exist_ok=True,parents=True);target.write_bytes(data)
    print('Verified',relative)
