using { Currency, managed, cuid } from '@sap/cds/common';

namespace bookshop;

/**
 * Entity representing books in the bookstore
 */
entity Books : managed {
  key ID           : UUID;
  title            : String(111) not null;
  descr            : String(1111);
  author_ID        : UUID;
  author           : Association to Authors on author.ID = author_ID;
  genre_ID         : Integer;
  genre            : Association to Genres on genre.ID = genre_ID;
  stock            : Integer default 0;
  price            : Decimal(9,2);
  currency_code    : String(3);
}

/**
 * Entity representing authors
 */
entity Authors : managed {
  key ID       : UUID;
  name         : String(111) not null;
  dateOfBirth  : Date;
  dateOfDeath  : Date;
  placeOfBirth : String;
  placeOfDeath : String;
  books        : Association to many Books on books.author = $self;
}

/**
 * Entity representing book genres/categories
 */
entity Genres : cuid {
  key ID       : Integer;
  name         : String(111) not null;
  descr        : String(1111);
  books        : Association to many Books on books.genre = $self;
}

/**
 * Entity for orders
 */
entity Orders : cuid, managed {
  OrderNo          : String(36);
  Items            : Composition of many OrderItems on Items.order = $self;
  total            : Decimal(9,2);
  currency_code    : String(3);
}

/**
 * Entity for order line items
 */
entity OrderItems : cuid {
  order_ID     : UUID;
  order        : Association to Orders on order.ID = order_ID;
  book_ID      : UUID;
  book         : Association to Books on book.ID = book_ID;
  amount       : Integer;
  netPrice     : Decimal(9,2);
}
