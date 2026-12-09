// Change the name and URL here. They update everywhere on the site.
export const SITE = {
  name: "Foldline PDF",
  url: "https://www.foldlinepdf.work",
  tagline: "Free PDF tools to merge, split, compress and convert PDF files online.",
};

export type Tool = { slug: string; title: string; desc: string; how: string[] };

export const TOOLS: Tool[] = [
  {
  slug: "edit-pdf", title: "Edit PDF",
  desc: "Click on text in your PDF to change it, or add new text, right in your browser.",
  how: ["Add your PDF file.", "Click any text on the page and type to change it, or use Add text.", "Select Download PDF to save the edited file."],
  },
  {
  slug: "word-to-pdf", title: "Word to PDF",
  desc: "Convert Word documents (.docx) to PDF in your browser, free.",
  how: ["Add your Word file (.docx).", "Select Convert to PDF and wait while each page is prepared.", "Your PDF downloads with the same fonts, layout and page size as the original."],
  },
  {
    slug: "business-registration", title: "Business Registration",
    desc: "Choose a structure, plan registration, check GST and prepare a filing packet.",
    how: ["Answer three questions to find a suitable structure.", "Follow the registration steps and check whether you need GST.", "Fill in the filing packet and download it to share with your CA or CS."],
  },
  {
  slug: "video-editor", title: "Video Editor",
  desc: "Trim, resize, rotate, mute and convert videos to MP4, GIF or MP3, right in your browser.",
  how: ["Add a video (MP4, MOV, WebM or MKV).", "Drag the sliders to pick the part you want, and choose size, rotation or sound.", "Select Export, then download the result."],
  },
  {
  slug: "video-overlay",
  title: "Add Text to Video",
  desc: "Add animated text, scrolling captions and images to your video, right in your browser.",
  how: [
    "Add your video.",
    "Add text or an image, drag it into place, and choose an animation.",
    "Press play to preview, then select Export video."
  ],
  },
  {
    slug: "merge-pdf", title: "Merge PDF",
    desc: "Combine several PDFs into one file, in the order you choose.",
    how: ["Add two or more PDF files.", "Use Up and Down to set the order.", "Select Merge PDFs to download the result."],
  },
  
  {
    slug: "split-pdf", title: "Split PDF",
    desc: "Extract the pages you need into a new PDF.",
    how: ["Add one PDF file.", "Enter pages, for example 1-3, 5, 8-10.", "Select Extract pages to download the new file."],
  },
  {
    slug: "images-to-pdf", title: "Images to PDF",
    desc: "Turn JPG and PNG images into a single PDF.",
    how: ["Add your JPG or PNG images.", "Use Up and Down to set the page order.", "Select Create PDF to download it."],
  },
  {
    slug: "watermark-pdf", title: "Add watermark text to PDF",
    desc: "Stamp a diagonal text watermark across every page.",
    how: ["Add one PDF file.", "Type the watermark text.", "Select Add watermark to download the result."],
  },
    {
    slug: "ocr", title: "OCR: Image or PDF to Text",
    desc: "Extract text from scanned PDFs and images, free.",
    how: ["Add a scanned PDF or an image.", "Choose the language of the document.", "Select Extract text, then copy or download the result."],
  },
];
