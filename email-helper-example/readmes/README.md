> You should know: this SKILL will require you to provide your account credentials. Your credentials will not be known to the AI, but they will be provided to the third-party application used by the SKILL.

# 0/ Introduction

This SKILL can:

- Read your email list
- Read email content
- Mark emails as read
- Send emails

# 1/ Installation

In the top-right corner, go to `Settings icon -> Password Manager`, add your email account and password, and note down the account ID you set. Then say this in the chat:

“My accountRef is <Account ID>, my email provider is <Gmail>, test whether you can connect to my mailbox.”

> Important: If you use Gmail, please set up a Gmail App Password instead of providing your original login password.

# 2/ How to Use

## 2.1/ Basic Usage

“Help me read unread emails from the last 5 days.”

## 2.2/ Advanced Usage

You can add common operations to `override.md`, for example:

When I say “Help me check the latest emails,” read unread emails from the last 5 days, then classify and process them as follows:

- Shopping: forward to `invoice.me@myemail.com`, and mark as read
- Business / Collaboration: forward to `tom@company.com`, and mark as read
- Other unclassified emails
  - Important emails: organize them into a Markdown file using the email summary template below, and save it as `mails/important-&lt;date&gt;.md`
  - Unimportant emails: mark them as read directly

### Email Template

```
# &lt;Date&gt; Important Email Summary

## &lt;Email Subject 1&gt;
- Sender Email:
- Sender Name:
- Email Content:
- Suggested Reply:

## &lt;Email Subject 2&gt;
- Sender Email:
- Sender Name:
- Email Content:
- Suggested Reply:

(and so on until the last email...)
```

&nbsp;

> This SKILL will use your account credentials to:
>
> send them to your email service provider in order to sign in to your email account.

&nbsp;