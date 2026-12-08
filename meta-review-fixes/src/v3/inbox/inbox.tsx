"use client";

// src/v3/inbox/inbox.tsx — Live Chat (Inbox), v3 shell.
// ALL state, realtime wiring and handlers are copied unchanged from src/app/(dashboard)/inbox/page.tsx.
// Only the page shell (header, "not connected" banner, empty state, pane frame) is new.
// ConversationList / MessageThread / ContactSidebar are the existing components, untouched.

import { useState, useCallback, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Conversation, Message, Contact, ConversationStatus } from "@/types";
import { useRealtime } from "@/hooks/use-realtime";
import { ConversationList } from "@/components/inbox/conversation-list";
import { MessageThread } from "@/components/inbox/message-thread";
import { ContactSidebar } from "@/components/inbox/contact-sidebar";
import { WifiOff, Inbox, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import "@/v3/shared/shared-v3.css";
import "./inbox.css";

export function InboxV3() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const deepLinkConvId = searchParams.get("c");

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [activeContact, setActiveContact] = useState<Contact | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [whatsappConnected, setWhatsappConnected] = useState<boolean | null>(null);
  const autoSelectedForDeepLinkRef = useRef<string | null>(null);

  useEffect(() => {
    const checkConnection = async () => {
      // Read through the server so the access token never reaches the browser.
      try {
        const res = await fetch("/api/whatsapp/connection", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          status: string | null;
          phone_number_id: string | null;
          has_token: boolean;
        };
        const isConnected =
          data.status === "connected" || (!!data.phone_number_id && data.has_token);
        setWhatsappConnected(isConnected);
      } catch {
        /* leave state unknown */
      }
    };
    checkConnection();
  }, []);

  // ── FIXED REAL-TIME MESSAGE ROUTING ──
  const handleMessageEvent = useCallback(
    (event: { eventType: string; new: Message; old: Partial<Message> }) => {
      const newMsg = event.new;
      if (event.eventType === "INSERT") {
        // 1. Append message to the thread view only if it belongs to the active conversation panel
        if (activeConversation && newMsg.conversation_id === activeConversation.id) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            const withoutOptimistic = prev.filter((m) => !m.id.startsWith("temp-"));
            return [...withoutOptimistic, newMsg];
          });
        }

        // 2. Update side rail metadata AND reorganize list order dynamically (WhatsApp Style)
        setConversations((prev) => {
          const targetExists = prev.some((c) => c.id === newMsg.conversation_id);

          if (!targetExists) {
            // If the conversation object doesn't exist in our state sidebar array yet,
            // wait for handleConversationEvent to insert it or ignore orphan logs.
            return prev;
          }

          const updatedList = prev.map((c) => {
            if (c.id === newMsg.conversation_id) {
              return {
                ...c,
                last_message_text: newMsg.content_text ?? "[Media/Template]",
                last_message_at: newMsg.created_at,
                unread_count:
                  activeConversation?.id === newMsg.conversation_id
                    ? 0
                    : c.unread_count + 1,
              };
            }
            return c;
          });

          // Sort dynamically with safe TypeScript fallback boundaries
          return [...updatedList].sort((a, b) => {
            const timeB = new Date(b.last_message_at ?? b.created_at ?? 0).getTime();
            const timeA = new Date(a.last_message_at ?? a.created_at ?? 0).getTime();
            return timeB - timeA;
          });
        });
      } else if (event.eventType === "UPDATE") {
        if (activeConversation && newMsg.conversation_id === activeConversation.id) {
          setMessages((prev) => prev.map((m) => (m.id === newMsg.id ? newMsg : m)));
        }
      }
    },
    [activeConversation]
  );

  // ── FIXED REAL-TIME CONVERSATION Deduplication ──
  const handleConversationEvent = useCallback(
    (event: { eventType: string; new: Conversation; old: Partial<Conversation> }) => {
      const conv = event.new;
      if (event.eventType === "INSERT") {
        setConversations((prev) => {
          // Strict Guard: If the conversation is already sitting inside our sidebar array, completely block duplication rows!
          if (prev.some((c) => c.id === conv.id)) return prev;
          return [conv, ...prev];
        });
        // The realtime payload is the raw conversations row, with no joined
        // contact, so the list would show "Unknown" until a reload. Fetch the
        // contact and attach it.
        if (conv.contact_id) {
          void createClient()
            .from("contacts")
            .select("*")
            .eq("id", conv.contact_id)
            .maybeSingle()
            .then(({ data }: { data: Contact | null }) => {
              if (!data) return;
              setConversations((prev) =>
                prev.map((c) => (c.id === conv.id ? { ...c, contact: data } : c))
              );
            });
        }
      } else if (event.eventType === "UPDATE") {
        setConversations((prev) => {
          const updated = prev.map((c) => (c.id === conv.id ? { ...c, ...conv } : c));
          // Keep list sorting perfectly chronological when conversation record changes
          return [...updated].sort((a, b) => {
            const timeB = new Date(b.last_message_at ?? b.created_at ?? 0).getTime();
            const timeA = new Date(a.last_message_at ?? a.created_at ?? 0).getTime();
            return timeB - timeA;
          });
        });
        if (activeConversation?.id === conv.id) {
          setActiveConversation((prev) => (prev ? { ...prev, ...conv } : prev));
        }
      }
    },
    [activeConversation]
  );

  useRealtime({
    channelName: "inbox-realtime",
    onMessageEvent: handleMessageEvent,
    onConversationEvent: handleConversationEvent,
    enabled: true,
  });

  const handleConversationsLoaded = useCallback(
    (loaded: Conversation[]) => {
      // Ensure initial mount load lists are cleanly sorted by timeline activity out of the box
      const sortedLoaded = [...loaded].sort((a, b) => {
        const timeB = new Date(b.last_message_at ?? b.created_at ?? 0).getTime();
        const timeA = new Date(a.last_message_at ?? a.created_at ?? 0).getTime();
        return timeB - timeA;
      });
      setConversations(sortedLoaded);

      if (
        deepLinkConvId &&
        autoSelectedForDeepLinkRef.current !== deepLinkConvId &&
        sortedLoaded.length > 0
      ) {
        autoSelectedForDeepLinkRef.current = deepLinkConvId;
        if (activeConversation?.id === deepLinkConvId) return;
        const match = sortedLoaded.find((c) => c.id === deepLinkConvId);
        if (match) {
          setActiveConversation(match);
          setActiveContact(match.contact ?? null);
          setMessages([]);
        }
      }
    },
    [deepLinkConvId, activeConversation]
  );

  const handleSelectConversation = useCallback(
    (conv: Conversation) => {
      setActiveConversation(conv);
      setActiveContact(conv.contact ?? null);
      setMessages([]);
      if (deepLinkConvId && deepLinkConvId !== conv.id) {
        router.replace("/inbox", { scroll: false });
      }
      setConversations((prev) =>
        prev.map((c) => (c.id === conv.id ? { ...c, unread_count: 0 } : c))
      );
    },
    [deepLinkConvId, router]
  );

  const handleMessagesLoaded = useCallback((loaded: Message[]) => {
    setMessages(loaded);
  }, []);

  const handleNewMessage = useCallback((msg: Message) => {
    setMessages((prev) => [...prev, msg]);
  }, []);

  const handleUpdateMessage = useCallback(
    (msgId: string, updates: Partial<Message>) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, ...updates } : m))
      );
    },
    []
  );

  const handleCloseConversation = useCallback(() => {
    setActiveConversation(null);
    setActiveContact(null);
    setMessages([]);
  }, []);

  const handleStatusChange = useCallback(
    (conversationId: string, status: ConversationStatus) => {
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, status } : c))
      );
      if (activeConversation?.id === conversationId) {
        setActiveConversation((prev) => (prev ? { ...prev, status } : prev));
      }
    },
    [activeConversation]
  );

  const handleAssignChange = useCallback(
    (conversationId: string, assignedAgentId: string | null) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, assigned_agent_id: assignedAgentId ?? undefined }
            : c
        )
      );
      if (activeConversation?.id === conversationId) {
        setActiveConversation((prev) =>
          prev
            ? { ...prev, assigned_agent_id: assignedAgentId ?? undefined }
            : prev
        );
      }
    },
    [activeConversation]
  );

  const hasActiveConv = !!activeConversation;
  const openCount = conversations.filter((c) => c.status === "open").length;

  return (
    <div className="inb3">
      <header className="inb3-top">
        <div className="inb3-title">
          <span className="inb3-ico"><Inbox size={17} aria-hidden /></span>
          <div>
            <h1>Live Chat</h1>
            <p>{openCount > 0 ? `${openCount} open conversation${openCount === 1 ? "" : "s"}` : "All caught up"}</p>
          </div>
        </div>
        <span className="v3-chip ok inb3-live"><i aria-hidden /> Live</span>
      </header>

      {whatsappConnected === false && (
        <div className="inb3-warn" role="status">
          <WifiOff size={14} aria-hidden />
          <p>
            WhatsApp is not connected. <a href="/settings?tab=whatsapp">Go to Settings</a> to connect your account.
          </p>
        </div>
      )}

      <div className="inb3-body">
        <div className={cn("inb3-pane inb3-list", hasActiveConv ? "hidden lg:flex" : "flex")}>
          <ConversationList
            activeConversationId={activeConversation?.id ?? null}
            onSelect={handleSelectConversation}
            conversations={conversations}
            onConversationsLoaded={handleConversationsLoaded}
          />
        </div>

        <div className={cn("inb3-pane inb3-main", hasActiveConv ? "flex" : "hidden lg:flex")}>
          {!hasActiveConv ? (
            <InboxEmpty whatsappConnected={whatsappConnected} />
          ) : (
            <MessageThread
              conversation={activeConversation}
              contact={activeContact}
              messages={messages}
              onMessagesLoaded={handleMessagesLoaded}
              onNewMessage={handleNewMessage}
              onUpdateMessage={handleUpdateMessage}
              onStatusChange={handleStatusChange}
              onAssignChange={handleAssignChange}
              onBack={handleCloseConversation}
            />
          )}
        </div>

        <div className="inb3-pane inb3-side hidden lg:block">
          <ContactSidebar contact={activeContact} conversation={activeConversation} />
        </div>
      </div>
    </div>
  );
}

function InboxEmpty({ whatsappConnected }: { whatsappConnected: boolean | null }) {
  return (
    <div className="inb3-empty">
      <span className="inb3-eico"><MessageSquare size={28} aria-hidden /></span>
      <h2>Your inbox is ready</h2>
      <p>Select a conversation from the left to start replying. New messages appear here in real time.</p>
      {whatsappConnected === false && <a href="/settings?tab=whatsapp" className="inb3-cta">Connect WhatsApp →</a>}
      {whatsappConnected === true && <small>No messages yet? Customers can message your business number to start a conversation.</small>}
    </div>
  );
}
