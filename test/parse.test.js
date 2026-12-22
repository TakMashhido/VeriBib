import { test } from "node:test";
import assert from "node:assert/strict";
import { splitReferences, extractFields, detectBibliography, cleanDoi, cleanLatex } from "../public/lib/parse.js";
import { titleSimilarity } from "../public/lib/fuzzy.js";

test("splits numbered APA references and extracts fields", () => {
  const text = `[1] Vaswani, A., Shazeer, N., & Polosukhin, I. (2017). Attention is all you need. Advances in Neural Information Processing Systems, 30.
[2] He, K., Zhang, X., Ren, S., & Sun, J. (2016). Deep residual learning for image recognition. IEEE Conference on Computer Vision and Pattern Recognition (CVPR), 770-778.`;
  const entries = splitReferences(text);
  assert.equal(entries.length, 2);
  const a = extractFields(entries[0]);
  assert.equal(a.title, "Attention is all you need");
  assert.deepEqual(a.surnames, ["vaswani", "shazeer", "polosukhin"]);
  assert.equal(a.year, 2017);
  const b = extractFields(entries[1]);
  assert.deepEqual(b.surnames, ["he", "zhang", "ren", "sun"]);
  assert.equal(b.pages, "770-778");
  assert.equal(b.venue, "IEEE Conference on Computer Vision and Pattern Recognition (CVPR)");
  assert.equal(detectBibliography(entries).style, "apa");
});

test("one identifier per line becomes one entry each", () => {
  const entries = splitReferences("10.1145/3065386\n1706.03762\nhttps://doi.org/10.1038/nature14539\narXiv:2103.00020");
  assert.equal(entries.length, 4);
  const ax = extractFields("1706.03762");
  assert.equal(ax.arxivId, "1706.03762");
  assert.equal(ax.year, null, "an arXiv id is not a year");
  assert.equal(extractFields("arXiv:2103.00020").title, undefined, "identifier label is not a title");
});

test("a wrapped DOI line stays with its reference", () => {
  const entries = splitReferences("LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521, 436-444.\nhttps://doi.org/10.1038/nature14539");
  assert.equal(entries.length, 1);
  assert.equal(extractFields(entries[0]).doi, "10.1038/nature14539");
});

test("IEEE quoted titles lose trailing punctuation", () => {
  const f = extractFields('[1] K. He, X. Zhang, S. Ren, and J. Sun, "Deep residual learning for image recognition," in Proc. CVPR, 2016, pp. 770-778.');
  assert.equal(f.title, "Deep residual learning for image recognition");
  assert.deepEqual(f.surnames, ["he", "zhang", "ren", "sun"]);
  assert.equal(f.year, 2016);
});

test("Vancouver authors are not mistaken for the title", () => {
  const f = extractFields("Smith JR, Doe A. A study of things in mice. N Engl J Med. 2003;348(5):1-10.");
  assert.equal(f.title, "A study of things in mice");
  assert.deepEqual(f.surnames, ["smith", "doe"]);
  assert.equal(f.year, 2003);
});

test("MLA with accented names", () => {
  const f = extractFields('Müller, Jürgen, and Anna van der Berg. "Über die Theorie der Dinge." Zeitschrift für Physik, vol. 12, no. 3, 1999, pp. 1-20.');
  assert.equal(f.title, "Über die Theorie der Dinge");
  assert.equal(f.surnames[0], "muller");
  assert.equal(f.year, 1999);
});

test("BibTeX with nested braces, LaTeX accents and mixed plain text", () => {
  const text = `[1] Weng, L. (2023). LLM-powered autonomous agents. Lil'Log. https://lilianweng.github.io/posts/2023-06-23-agent/
[2] @misc{key,
  author = {G{\\"o}del, Kurt and {World Health Organization}},
  title = {{BERT} and the {\\"U}ber guide \\& more},
  howpublished = {\\url{https://example.org/post}},
  year = 2023
}`;
  const entries = splitReferences(text);
  assert.equal(entries.length, 2);
  const f = extractFields(entries[1]);
  assert.equal(f.format, "bibtex");
  assert.equal(f.title, "BERT and the Über guide & more");
  assert.deepEqual(f.authors.map((a) => a.family), ["Gödel", "World Health Organization"]);
  assert.equal(f.url, "https://example.org/post");
  assert.equal(f.year, 2023);
  assert.equal(f.type, "misc");
});

test("BibTeX eprint becomes an arXiv id", () => {
  const f = extractFields("@misc{r, title={CLIP}, author={Radford, Alec and others}, year={2021}, eprint={2103.00020}, archivePrefix={arXiv}}");
  assert.equal(f.arxivId, "2103.00020");
  assert.equal(f.type, "preprint");
  assert.deepEqual(f.surnames, ["radford"]);
});

test("RIS records", () => {
  const ris = "TY  - JOUR\nAU  - LeCun, Yann\nAU  - Bengio, Yoshua\nTI  - Deep learning\nJO  - Nature\nPY  - 2015\nDO  - 10.1038/nature14539\nER  - \nTY  - BOOK\nAU  - Goodfellow, Ian\nTI  - Deep Learning\nPY  - 2016\nPB  - MIT Press\nER  - ";
  const entries = splitReferences(ris);
  assert.equal(entries.length, 2);
  const a = extractFields(entries[0]);
  assert.equal(a.doi, "10.1038/nature14539");
  assert.deepEqual(a.surnames, ["lecun", "bengio"]);
  assert.equal(extractFields(entries[1]).type, "book");
});

test("cleanDoi trims punctuation but keeps balanced parentheses", () => {
  assert.equal(cleanDoi("(DOI: 10.1016/j.fake.2023.03.099)."), "10.1016/j.fake.2023.03.099");
  assert.equal(cleanDoi("10.1002/(SICI)1097-4571(199806)49:8<693::AID-ASI4>3.0.CO;2-0").startsWith("10.1002/(SICI)1097-4571(199806)49:8"), true);
});

test("cleanLatex", () => {
  assert.equal(cleanLatex("Schr{\\\"o}dinger --- {\\'E}cole"), "Schrödinger — École");
});

test("title similarity is symmetric and resists padded fakes", () => {
  assert.equal(titleSimilarity("Attention is all you need", "Attention Is All You Need"), 1);
  assert.ok(titleSimilarity("Deep residual learning", "Deep Residual Learning for Image Recognition") >= 0.8);
  assert.ok(titleSimilarity("Quantum supremacy in recursive neural networks with non-abelian gauge fields", "Recursive neural networks - Six degree-of-freedom maneuvering simulation capabilities") < 0.55);
  assert.ok(titleSimilarity("ImageNet classification with deep convolutional neural networks", "Deep learning") < 0.3);
});

// --- text copied straight out of a PDF -------------------------------------

test("PDF paste: heading, hard-wrapped lines, hyphenated words and wrapped DOIs", () => {
  const text = `References
Vaswani, A., Shazeer, N., Parmar, N., Uszkoreit, J., Jones, L., Gomez, A. N., Kaiser, Ł.,
& Polosukhin, I. (2017). Attention is all you need. Advances in Neural Information
Processing Systems, 30, 5998–6008.
He, K., Zhang, X., Ren, S., & Sun, J. (2016). Deep residual learning for image recog-
nition. In Proceedings of the IEEE Conference on Computer Vision and Pattern Recog-
nition (pp. 770–778). https://doi.org/10.1109/CVPR.2016.90
LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521(7553), 436–444.
https://doi.org/10.1038/nature14539`;
  const entries = splitReferences(text);
  assert.equal(entries.length, 3, "heading must not become part of an entry and no entry may be swallowed");
  const [a, b, c] = entries.map(extractFields);
  assert.equal(a.title, "Attention is all you need");
  assert.equal(a.surnames[0], "vaswani");
  assert.equal(b.title, "Deep residual learning for image recognition");
  assert.equal(b.doi, "10.1109/CVPR.2016.90");
  assert.equal(b.venue, "Proceedings of the IEEE Conference on Computer Vision and Pattern Recognition");
  assert.equal(c.title, "Deep learning");
  assert.equal(c.doi, "10.1038/nature14539");
});

test("PDF paste: page numbers are dropped, bare list numbers become markers", () => {
  const entries = splitReferences(`1
Vaswani A, Shazeer N, Parmar N. Attention is all you need. Adv Neural Inf Process Syst.
2017;30:5998-6008.
12
2
He K, Zhang X, Ren S, Sun J. Deep residual learning for image recognition. CVPR.
2016:770-8.`);
  assert.equal(entries.length, 2);
  assert.equal(extractFields(entries[1]).year, 2016);
});

test("PDF paste: a DOI broken across two lines is rejoined", () => {
  const entries = splitReferences("Smith, J. (2020). A study of things. Journal of Stuff, 4(2), 1-10. https://doi.org/10.1016/j.jstuff.\n2020.01.002");
  assert.equal(entries.length, 1);
  assert.equal(extractFields(entries[0]).doi, "10.1016/j.jstuff.2020.01.002");
});

test("PDF paste: ligature glyphs, soft hyphens and spacing accents are repaired", () => {
  const [e] = splitReferences("Sch¨olkopf, B. (2001). Speciﬁc kernel meth­ods for eﬃcient learning. Journal of Learning, 3, 1-9.");
  const f = extractFields(e);
  assert.equal(f.title, "Specific kernel methods for efficient learning");
  assert.deepEqual(f.surnames, ["scholkopf"]);
});

const NO_SPACES = "E. R.Dorseyet al., “TheEmergingEvidenceof theParkinsonPan demic,”JournalofParkinson’sDisease,vol.8,no.s1,pp.S3–S8,2018.";

test("PDF paste: a reference that lost its spaces is split back into words", () => {
  const f = extractFields(splitReferences(NO_SPACES)[0]);
  assert.equal(f.title, "The Emerging Evidence of the Parkinson Pan demic");
  assert.deepEqual(f.surnames, ["dorsey"]);
  assert.equal(f.venue, "Journal of Parkinson’s Disease");
  assert.equal(f.volume, "8");
  assert.equal(f.year, 2018);
  assert.equal(f.raw, NO_SPACES, "the pasted text itself is shown unchanged");
});

test("PDF paste: numbered references without spaces after the marker are separated", () => {
  const entries = splitReferences(`[1]${NO_SPACES}\n[2]Y.LeCun,Y.Bengio,andG.Hinton,“Deeplearning,”Nature,vol.521,pp.436–444,2015.`);
  assert.equal(entries.length, 2);
  const f = extractFields(entries[1]);
  assert.deepEqual(f.surnames, ["lecun", "bengio", "hinton"]);
  assert.equal(f.year, 2015);
});

test("PDF paste: APA text without spaces keeps its DOI intact", () => {
  const f = extractFields("Dorsey,E.R.,Sherer,T.,Okun,M.S.,&Bloem,B.R.(2018).TheEmergingEvidenceoftheParkinsonPandemic.JournalofParkinson’sDisease,8(1),3–8.https://doi.org/10.3233/JPD-181474");
  assert.equal(f.title, "The Emerging Evidence of the Parkinson Pandemic");
  assert.equal(f.doi, "10.3233/JPD-181474");
  assert.equal(f.surnames[0], "dorsey");
  assert.equal(f.venue, "Journal of Parkinson’s Disease");
});

test("references with normal spacing are never re-spaced", () => {
  for (const r of [
    "Krizhevsky, A., Sutskever, I., & Hinton, G. (2017). ImageNet classification with deep convolutional neural networks. Communications of the ACM, 60(6), 84-90.",
    "McDonald, R., & LeCun, Y. (2019). PyTorch and GitHub for BioMed research. PLoS ONE, 4(2), 1-9.",
    "Bundesverfassungsgericht, A. (2009). Verfassungsrechtliche Grundlagen der Informationsgesellschaft. Verwaltungsarchiv, 4(2), 1-9.",
  ]) assert.equal(extractFields(r).lostSpaces, undefined, r);
});

test("title similarity ignores spacing but not wording", () => {
  assert.equal(titleSimilarity("TheEmergingEvidenceof theParkinsonPan demic", "The Emerging Evidence of the Parkinson Pandemic"), 1);
  assert.ok(titleSimilarity("TheEmergingEvidenceof theParkinsonPan demic", "The Emerging Evidence of the Alzheimer Pandemic") < 0.8);
});

test("an Epub year next to the issue year is kept as an alternative year", () => {
  const f = extractFields("Smith J, Lee K. A trial of things. Lancet. 2019 Jan;393(1):1-9. Epub 2018 Dec 5.");
  assert.equal(f.year, 2019);
  assert.deepEqual(f.altYears, [2018]);
});

test("page ranges and years inside titles are not mistaken for the publication year", () => {
  assert.equal(extractFields("Moonen, Justine E., et al. “Cerebral Blood Flow and Cognition.” Hypertension, vol. 77, no. 6, 2021, pp. 2075–2083.").year, 2021);
  assert.equal(extractFields("M. Neri and G. Blanco, “Rebuilding the Etna Landscape After the 2018 Earthquake,” Applied Sciences, vol. 16, no. 15, p. 7526, 2026.").year, 2026);
});

test("quoted phrases inside a title do not cut it short", () => {
  assert.equal(extractFields("V. D. Johnston, “Erratum: “Spectra of 11 L and T Dwarfs” (2019 RNAAS 3 52),” Research Notes of the AAS, vol. 3, 2019.").title, "Erratum: “Spectra of 11 L and T Dwarfs” (2019 RNAAS 3 52)");
  assert.equal(extractFields("Tanaka, K. (2021). A Concept of “Boundary Determination” in Skull Base Surgery. Journal of Craniofacial Surgery, 32(8), 820–822.").title, "A Concept of “Boundary Determination” in Skull Base Surgery");
});

test("double surnames and all-capital names are read in full", () => {
  assert.deepEqual(extractFields("P. Ramchandra Baviskar and V. B. Tungikar, “Detection of multiple cracks by vibrations,” Structures, vol. 10, 2014.").surnames, ["baviskar", "tungikar"]);
  assert.equal(extractFields("HURLEY, BERNARD R., et al. “Laser treatment for retinopathy.” Retina, vol. 26, no. 7, 2006.").surnames[0], "hurley");
});

test("PDF paste: wrapped journal lines and stray numbers do not start a new reference", () => {
  const entries = splitReferences(`Lester, D. (1991). Social Correlates of Suicide in Urban and Rural Regions.
Perceptual and Motor Skills, 73(1), 274–274. https://doi.org/10.2466/pms.1991.73.1.274
van Norren, D., & Vos, J. J. (2015). Light damage to the retina: an historical approach.
Eye, 30(2), 169–172. https://doi.org/10.1038/eye.2015.218
Lin, Z., Liu, M., & Yang, P. (2019).
Genome-Wide DNA Methylation Profiling in the Lotus Flower. Plants, 8(5),
135. https://doi.org/10.3390/plants8050135`);
  assert.equal(entries.length, 3);
  assert.deepEqual(entries.map((e) => extractFields(e).year), [1991, 2015, 2019]);
});

test("PDF paste: joined names, acronyms and a journal that starts with a year are separated", () => {
  assert.deepEqual(extractFields("G.SarwarandJ.Alam,“Kineticevolutionoffluctuations,”InternationalJournalofModernPhysicsA,vol.33,2018.").surnames, ["sarwar", "alam"]);
  const f = extractFields("Su,W.,Lee,S.,&Matyjas,J.D.(2010).TheOptimalPowerforRayleighFadingLinks.2010IEEEInternationalConferenceonCommunications,1–5.");
  assert.equal(titleSimilarity(f.title, "The Optimal Power for Rayleigh Fading Links"), 1);
  assert.deepEqual(splitReferences("[1]Li,D.(2014).Removalofnitrogen.Water,3,1–9.\n[2]vanNorren,D.(2015).Lightdamage.Eye,30,1–9.").length, 2);
});

test("unnumbered lists: unusual names after a finished entry start a new one", () => {
  const entries = splitReferences(`Müller, R. (2024). The evolution of frameworks. History of Science, 46(4). https://doi.org/10.1007/s40656-024-00629-3
박연관. (2015). A study on the Trickster in folktales. Folklore, 24(3), 225–248. https://doi.org/10.21485/hufsea.2015.24.3.009
K, U. R., & P, A. P. (2023). Hybrid Deep Learning Classification. ICISCoIS, 688–693. https://doi.org/10.1109/iciscois56541.2023.10100467
Lusiana, & Kesumawati, N. (2023). Mathematical proving. Journal of Mathematics, 4(1), 1–9.`);
  assert.equal(entries.length, 4);
});

test("unnumbered lists: titles, brackets and venues broken across lines stay in one entry", () => {
  const entries = splitReferences(`Pan, J., & Qiu, X. (2026). Career prospect evaluation under multi-objective optimization.
International Conference on Machine Vision (MVDL 2026), 19.
J. V. Bukowski and C. M. Steel, “Case study of a platform testing initiative,” in Symposium. 1999 Proceedings (Cat.
No.99CH36283), pp. 224–229, 1999.
W. Guzman and A. J. Pyrtle, “Anthropogenic radionuclides in Puerto Rico,” in Proceedings of OCEANS 2005
MTS/IEEE, pp. 1104–1109, 2005.
A. Novak, “Edge Detection,” in 2007 IEEE International Conference on Image Processing, pp.
III–49–III–52, 2007.`);
  assert.equal(entries.length, 4);
});

test("a German quotation does not swallow the entries after it", () => {
  const entries = splitReferences(`Novak, A. (2012). Risk models. 7th Conference „Business and Management“, 1–6.
Ma, Y., & Bland, J. (2025). Pupil size patterns. Vision, 3(1), 1–9.
Smith, J. (2020). A study of things. Journal of Stuff, 4(2), 1–10.`);
  assert.equal(entries.length, 3);
});

test("a note after a DOI stays with its entry", () => {
  const entries = splitReferences("Smith, J. (2020). A study of things. Journal of Stuff, 4(2), 1–10. https://doi.org/10.1016/j.stuff.2020.01\nAccessed 5 May 2021.");
  assert.equal(entries.length, 1);
});
