"""Local UI checks with Playwright, synthetic subtitle files and a silent WAV."""
import io
import json
import os
from pathlib import Path
import wave
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parent
URL='https://cuts.test/'

def silent_audio():
    raw=io.BytesIO()
    with wave.open(raw,'wb') as track:
        track.setnchannels(1)
        track.setsampwidth(2)
        track.setframerate(8000)
        track.writeframes(bytes(21500*16))
    return raw.getvalue()

def example(name):
    return (ROOT/'examples'/name).read_bytes().replace(b"\r\n",b"\n")

def test_app(pw,engine):
    browser=getattr(pw,engine).launch(executable_path=os.getenv(engine.upper()+'_PATH') or None)
    for lang,mode,width in [('en-US','light',1220), ('zh-CN','dark',360)]:
        c=browser.new_context(locale=lang,color_scheme=mode,offline=(engine=='chromium'),
                              viewport={'width':width,'height':880})
        errors,seen=[],[]
        def fixture(route):
            if route.request.url==URL:
                return route.fulfill(body=(ROOT/'index.html').read_bytes(),content_type='text/html; charset=utf-8')
            if route.request.url.startswith("blob:"+URL):
                return route.continue_()
            seen.append(route.request.url)
            return route.abort()
        c.route("**/*",fixture)
        p=c.new_page()
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.on("console",lambda m:errors.append(m.text) if m.type=="error" else None)
        p.set_default_timeout(11000)
        p.goto(URL)
        get,click=p.locator,p.click
        def download(selector):
            with p.expect_download() as item:
                click(selector)
            return item.value.path().read_bytes()
        def upload(side,name,raw):
            get("#file"+side).set_input_files({"name":name,"mimeType":"text/plain","buffer":raw})
        def no_spill():
            for w in [320,375,580,680,950,1200,width]:
                p.set_viewport_size({'width':w,'height':900})
                assert p.evaluate('document.documentElement.scrollWidth')==w,w
        expect(get("#studio")).to_be_visible()
        no_spill()
        click("#calibrate summary")
        click("#solve")
        assert json.loads(download("#report"))['driftPerHour']==2
        click("#openCuts")
        expect(get("#cueRows .cue")).to_have_count(2)
        assert get("#cutStart").input_value()=="6000"
        assert get("#cutStart").get_attribute("max")=="8000"
        expect(get("#saveTrack")).to_be_disabled()
        assert download("#saveWindows")==example("report.json")
        click("#evidence summary")
        expect(get("#anchorLines")).to_contain_text("blue cord")
        expect(get("#anchorLines")).to_contain_text("Clear the field.")
        no_spill()
        click("#evidence summary")
        get("#agreed").check()
        assert download("#saveKeep")==example("early.csv")
        assert download("#saveTrack")==example("early.srt")
        click("#late")
        assert not get("#agreed").is_checked()
        expect(get("#saveKeep")).to_be_disabled()
        get("#agreed").check()
        assert download("#saveKeep")==example("late.csv")
        assert download("#saveTrack")==example("late.srt")
        assert download("#saveSeconds")==b"Start,End,Name\n0.000,8.000,\n18.000,31.500,\n"
        report=download("#saveMap")
        assert json.loads(report)['clipped_outputs']==1 and '气球'.encode() not in report
        get("#exact").fill("9200")
        click("#setExact")
        expect(get("#joinNote")).to_contain_text("6000")
        expect(get("#agreed")).to_be_disabled()
        get("#exact").fill("7000")
        get("#exact").press("Enter")
        expect(get("#readout")).to_contain_text("00:07.000")
        expect(get('[data-cue="3"] .chosen')).to_contain_text("00:07.000")
        get("#cutStart").focus()
        get("#cutStart").press("Home")
        expect(get("#readout")).to_contain_text("00:06.000")
        click("#late")
        click("#listen summary")
        get("#mediaInput").set_input_files({"name":"silence.wav","mimeType":"audio/wav","buffer":silent_audio()})
        expect(get("#toJoin")).to_be_enabled(timeout=15000)
        click("#toJoin")
        expect(get("#watchTime")).to_have_text("00:08.000")
        expect(get("#watchText")).to_contain_text("请让开")
        click('[data-cue="3"] .seek')
        expect(get("#watchTime")).to_have_text("00:06.200")
        expect(get("#watchText")).to_contain_text("别松手")
        click("#early")
        expect(get("#watchText")).to_have_text("—")
        no_spill()
        click("#release")
        expect(get("#watchPanel")).to_be_hidden()
        assert get("#sound").get_attribute("src") is None
        click("#everyCue")
        expect(get("#cueRows .cue")).to_have_count(8)
        click("#cutLang")
        assert get("html").get_attribute("lang")==('en' if lang.startswith('zh') else 'zh-CN')
        click("#cutLang")
        click("#endButton")
        get("#endMs").fill("37000")
        expect(get("#cutOutput")).to_be_hidden()
        click("#useEnd")
        assert json.loads(download("#saveWindows"))["duration"]==27000
        click("#known")
        expect(get("#clipSummary")).to_contain_text("1")
        assert download("#saveTrack")==example("early.srt")
        expect(get("#saveWindows")).to_be_hidden()
        no_spill()
        get("#units").select_option("ms")
        expect(get("#cutStatus.problem")).to_be_visible()
        expect(get("#cutOutput")).to_be_hidden()
        click("#cutClear")
        upload("CSV","known.csv",b"in_ms,out_ms\n0,6000\n16000,31500\n")
        upload("Target","clip.vtt",b"WEBVTT\n\n00:01.000 --> 00:02.000\n<img src=x>\n\n00:18.000 --> 00:19.000\nEND\n")
        expect(get("#cutOutput")).to_be_visible()
        assert get("#cueRows img").count()==0
        assert b"00:00:08.000 --> 00:00:09.000" in download("#saveTrack")
        click("#flight")
        upload("Full","full.srt",example("full.srt"))
        expect(get("#cutOutput")).to_be_hidden()
        assert "translation.srt" not in get("#nameTarget").inner_text()
        upload("Edit","edit.srt",example("edited.srt"))
        upload("Target","T.srt",example("translation.srt"))
        expect(get("#cutOutput")).to_be_visible()
        assert download("#saveWindows")==example("report.json")
        upload("Edit","bad.srt",example("edited.srt").replace(b"Clear",b"Change"))
        expect(get("#cutStatus.problem")).to_be_visible()
        expect(get("#saveTrack")).to_be_disabled()
        assert get("#cueRows").text_content()==""
        upload("Full","bad.srt",b"\xff")
        expect(get("#cutStatus")).to_contain_text("UTF-8")
        click("#cutClear")
        assert "bad.srt" not in get("#desk").text_content()
        click("#openShift")
        expect(get("#studio")).to_be_visible()
        assert not seen and not errors,(seen,errors)
        print(engine,lang,"OK · inferred cuts, two lists, offline playback and timing exports",flush=True)
        c.close()
    browser.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        test_app(pw,os.getenv('TEST_ENGINE','chromium'))
